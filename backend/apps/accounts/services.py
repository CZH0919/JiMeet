"""账号登录、个人资料与隐私确认服务。"""
import uuid

from django.contrib.auth import authenticate
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError, transaction

from apps.accounts import ratelimit, verification
from apps.accounts.identity import is_tongji_email, resolve_role
from apps.accounts.locking import lock_active_user
from apps.accounts.models import User
from apps.accounts.passwords import validate_new_password
from apps.accounts.sso import SSOIdentity
from apps.core import clock
from apps.files.storage import discard_avatar, staged_avatar
from apps.core.choices import Role
from apps.core.errors import BizError, ErrorCode, Forbidden, ValidationFailed

PASSWORD_BACKEND = "apps.accounts.backends.EmailPasswordBackend"


def _auth_failed() -> BizError:
    """构造不泄露身份冲突细节的认证失败异常。

    Returns:
        BizError: AUTH_FAILED、HTTP 401；由调用方决定何时抛出。
    """
    return BizError("认证身份无效或存在冲突", code=ErrorCode.AUTH_FAILED, http_status=401)


def _register_rejected(email: str, ip: str, details: dict) -> ValidationFailed:
    """记录一次注册失败并构造校验异常。

    Args:
        email: 已规范化的邮箱，用于邮箱键计数。
        ip: 来源 IP，用于 IP 键计数；可为空字符串。
        details: 对外字段校验详情。

    Returns:
        ValidationFailed: 携带详情的 400 异常，由调用方抛出。
    """
    ratelimit.record_auth_failure(email=email, ip=ip, kind=ratelimit.KIND_REGISTER)
    return ValidationFailed(details=details)


def register_with_password(
    *, email: str, password: str, password_confirm: str, name: str, role: str,
    session_key: str | None, nickname: str | None = None, ip: str = "",
) -> User:
    """邮箱验证码注册普通账号，校验域名、密码一致性与密码策略，不覆盖已有账号。

    注册成功返回的用户未登录；建立会话由调用方完成。
    域名不符、邮箱冲突与密码不合规计为失败，参与失败限流。

    Args:
        email: 注册邮箱，服务内去除首尾空白并小写化。
        password: 自设密码，须通过 Django 密码验证器。
        password_confirm: 确认密码，须与 password 完全一致。
        name: 展示姓名，1～32 字，仅作未核验展示信息。
        role: 必填展示身份标签 student 或 teacher，注册后本人不可修改，不作授权依据。
        session_key: 完成该邮箱核验的会话键，资格与新账号在同一事务内提交。
        nickname: 可选昵称；缺省由管理器生成，不取自姓名或邮箱。
        ip: 来源 IP，用于失败限流；可为空字符串。

    Returns:
        User: 新建的普通用户（is_admin=False，隐私未确认）。

    Raises:
        ValidationFailed: 邮箱域名不合规、邮箱已注册（含并发与大小写变体，提示
            “该邮箱已注册，请登录”）、两次密码不一致、密码或资料不合规、
            注册资格缺失或过期，400。
        BizError: 失败次数超限，RATE_LIMITED、HTTP 429。
    """
    normalized = (email or "").strip().lower()
    ratelimit.check_auth_limits(email=normalized, ip=ip, kind=ratelimit.KIND_REGISTER)
    if not is_tongji_email(normalized):
        raise _register_rejected(normalized, ip, {"email": "须为 @tongji.edu.cn 邮箱"})
    clean_name = (name or "").strip()
    if not 1 <= len(clean_name) <= 32:
        raise _register_rejected(normalized, ip, {"name": "姓名须为 1 至 32 字"})
    if nickname is not None and not 1 <= len(nickname.strip()) <= 32:
        raise _register_rejected(normalized, ip, {"nickname": "昵称须为 1 至 32 字"})
    if role not in Role.values:
        raise _register_rejected(normalized, ip, {"role": "身份须为 student 或 teacher"})
    if password != password_confirm:
        raise _register_rejected(normalized, ip, {"password_confirm": "两次输入的密码不一致"})
    # 使用未保存实例执行相似度校验，避免密码与邮箱、姓名相近。
    candidate = User(email=normalized, name=clean_name)
    try:
        validate_new_password(password, user=candidate)
    except DjangoValidationError as exc:
        raise _register_rejected(
            normalized, ip, {"password": "；".join(exc.messages)}
        ) from None
    try:
        with transaction.atomic():
            verified_at = verification.consume_registration_grant(normalized, session_key)
            try:
                with transaction.atomic():
                    user = User.objects.create_user(
                        email_verified_at=verified_at,
                        real_id=f"reg_{uuid.uuid4().hex[:24]}",
                        name=clean_name,
                        email=normalized,
                        password=password,
                        role=role,
                        is_admin=False,
                        **({"nickname": nickname.strip()} if nickname is not None else {}),
                    )
            except IntegrityError as error:
                diagnostic = getattr(error.__cause__, "diag", None)
                if getattr(diagnostic, "constraint_name", None) != "user_email_lower_uniq":
                    raise
                # 并发注册的另一方已建号，本次已核验的资格仍须消费。
                user = None
    except ValidationFailed:
        ratelimit.record_auth_failure(email=normalized, ip=ip, kind=ratelimit.KIND_REGISTER)
        raise
    if user is None:
        raise _register_rejected(normalized, ip, {"email": "该邮箱已注册，请登录"})
    ratelimit.clear_failures(scope="email", value=normalized, kind=ratelimit.KIND_REGISTER)
    return user


def login_with_password(*, email: str, password: str, ip: str = "") -> User:
    """邮箱密码登录；失败统一 401，凭据正确但停用返回 403。

    不存在邮箱、错误密码与不可用密码的失败口径一致，不泄露账号是否存在；
    失败计数按邮箱键与 IP 键落库，成功登录清除邮箱键计数。

    Args:
        email: 登录邮箱，服务内去除首尾空白并小写化。
        password: 原始密码。
        ip: 来源 IP，用于失败限流；可为空字符串。

    Returns:
        User: 已启用的认证用户，会话建立由调用方完成。

    Raises:
        BizError: 凭据不合法，AUTH_FAILED、HTTP 401。
        Forbidden: 凭据正确但账号已停用。
        BizError: 失败次数超限，RATE_LIMITED、HTTP 429。
    """
    normalized = (email or "").strip().lower()
    ratelimit.check_auth_limits(email=normalized, ip=ip, kind=ratelimit.KIND_LOGIN)
    user = authenticate(email=normalized, password=password)
    if user is None:
        ratelimit.record_auth_failure(email=normalized, ip=ip, kind=ratelimit.KIND_LOGIN)
        raise BizError("邮箱或密码不正确", code=ErrorCode.AUTH_FAILED, http_status=401)
    if not user.is_active:
        ratelimit.record_auth_failure(email=normalized, ip=ip, kind=ratelimit.KIND_LOGIN)
        raise Forbidden("账号已停用")
    ratelimit.clear_failures(scope="email", value=normalized, kind=ratelimit.KIND_LOGIN)
    return user


def login_with_code(*, email: str, code: str, session_key: str | None, ip: str = "") -> User:
    """邮箱验证码登录；仅建立已注册、启用账号的会话。

    验证码绑定发码时的用途、邮箱与会话，成功后一次性消费；错误、过期或
    串用的验证码 400，错码次数沿用同一限制（连续 5 次作废）。账号不存在
    或不可用统一 401，凭据正确但账号停用 403。SMTP 故障不影响密码登录。

    Args:
        email: 登录邮箱，服务内去除首尾空白并小写化。
        code: 六位数字验证码字符串。
        session_key: 发码时的会话键；不匹配视同无有效验证码。
        ip: 来源 IP，用于失败限流；可为空字符串。

    Returns:
        User: 已启用的认证用户，会话建立由调用方完成。

    Raises:
        ValidationFailed: 验证码错误、过期、已消费或会话不匹配，400。
        BizError: 账号不存在或不可用，AUTH_FAILED、HTTP 401。
        Forbidden: 账号已停用。
        BizError: 失败次数超限，RATE_LIMITED、HTTP 429。
    """
    normalized = (email or "").strip().lower()
    ratelimit.check_auth_limits(email=normalized, ip=ip, kind=ratelimit.KIND_LOGIN)
    try:
        user = verification.consume_login_code(email=normalized, code=code, session_key=session_key)
    except ValidationFailed:
        ratelimit.record_auth_failure(email=normalized, ip=ip, kind=ratelimit.KIND_LOGIN)
        raise
    if user is None:
        ratelimit.record_auth_failure(email=normalized, ip=ip, kind=ratelimit.KIND_LOGIN)
        raise BizError("该邮箱尚未注册或账号不可用", code=ErrorCode.AUTH_FAILED, http_status=401)
    if not user.is_active:
        ratelimit.record_auth_failure(email=normalized, ip=ip, kind=ratelimit.KIND_LOGIN)
        raise Forbidden("账号已停用")
    ratelimit.clear_failures(scope="email", value=normalized, kind=ratelimit.KIND_LOGIN)
    return user


def login_with_sso(identity: SSOIdentity) -> User:
    """按可信身份标识查找、绑定或创建用户。

    查找及绑定在事务中执行；不会把已绑定 subject 改绑到其他账号。

    Args:
        identity: SSOIdentity，含非空且长度合法的 subject、real_id、name 和允许域名的 email。

    Returns:
        User: 已启用的用户；重复登录保留已有昵称和资料。

    Raises:
        BizError: 身份无效、标识冲突或唯一约束冲突，错误码 AUTH_FAILED。
        Forbidden: 命中已停用账号。
    """
    values = (identity.real_id, identity.name, identity.email, identity.subject)
    limits = (32, 32, 254, 191)
    # 在查询或写库前校验身份字段，避免通过约束错误暴露冲突信息。
    if any(not isinstance(value, str) or not value.strip() or len(value.strip()) > limit
           for value, limit in zip(values, limits)):
        raise _auth_failed()
    real_id, name, email, subject = (value.strip() for value in values)
    if not is_tongji_email(email):
        raise _auth_failed()
    try:
        with transaction.atomic():
            user = User.objects.select_for_update().filter(sso_subject=subject).first()
            if user is not None:
                # 稳定 subject 不得被用于登录另一个编号的账号。
                if user.real_id != real_id:
                    raise _auth_failed()
            else:
                user = User.objects.select_for_update().filter(real_id=real_id).first()
                if user is not None:
                    if user.sso_subject is not None:
                        raise _auth_failed()
                    if not user.is_active:
                        raise Forbidden("账号已停用")
                    user.sso_subject = subject
                    user.save(update_fields=["sso_subject", "updated_at"])
                else:
                    user = User.objects.create_user(
                        real_id=real_id, name=name, email=email,
                        role=resolve_role(real_id), sso_subject=subject, is_admin=False,
                    )
            if not user.is_active:
                raise Forbidden("账号已停用")
            return user
    except IntegrityError:
        # 包括邮箱冲突和并发首次登录唯一约束冲突，不向客户端泄露数据库信息。
        raise _auth_failed() from None


@transaction.atomic
def update_profile(user: User, nickname=None, email_notify_enabled=None) -> User:
    """更新本人昵称及保留的邮件偏好兼容字段；不触发邮件发送。

    Args:
        user: 待更新的用户对象，访问身份由调用方保证。
        nickname: 可选字符串；去除首尾空白后须为 1～32 字，None 表示不修改。
        email_notify_enabled: 可选 bool；None 表示不修改，不能用字符串或数字代替。

    Returns:
        User: 原用户对象，包含已保存的新值；没有提供字段时不写数据库。

    Raises:
        ValidationFailed: 昵称或通知开关类型、取值不合法。
    """
    user = lock_active_user(user)
    fields = []
    if nickname is not None:
        if not isinstance(nickname, str) or not 1 <= len(nickname.strip()) <= 32:
            raise ValidationFailed(details={"nickname": "昵称须为 1 至 32 字"})
        fields.append("nickname")
    if email_notify_enabled is not None:
        if type(email_notify_enabled) is not bool:
            raise ValidationFailed(details={"email_notify_enabled": "须为布尔值"})
        fields.append("email_notify_enabled")
    # 所有参数校验完成后再修改对象，避免失败调用留下部分内存变更。
    if "nickname" in fields:
        user.nickname = nickname.strip()
    if "email_notify_enabled" in fields:
        user.email_notify_enabled = email_notify_enabled
    if fields:
        user.save(update_fields=[*fields, "updated_at"])
    return user


def give_privacy_consent(user: User) -> User:
    """记录首次隐私告知确认，重复调用保留首次时间。

    Args:
        user: 已明确确认隐私告知的当前用户。

    Returns:
        User: 已从数据库刷新确认状态的原用户对象。
    """
    now = clock.now()
    User.objects.filter(pk=user.pk, is_active=True, privacy_consented_at__isnull=True).update(
        privacy_consented_at=now, updated_at=now,
    )
    user.refresh_from_db()
    return user


def replace_avatar(user: User, upload) -> User:
    """上传或整体替换本人头像；提交成功后清理旧文件。

    新文件先落盘，业务事务失败清理新文件并保留原头像；替换成功提交后
    尝试清理旧文件，清理失败仅记日志（不影响本次替换结果）。

    Args:
        user: 当前用户（按会话身份，只能替换本人头像）。
        upload: 校验通过的上传对象，由文件层验证格式、大小与特征。

    Returns:
        User: 更新头像字段后的用户对象。

    Raises:
        ValidationFailed: 头像校验失败（INVALID_AVATAR_FILE）。
        OSError: 文件写入失败。
    """
    with staged_avatar(upload) as stored:
        with transaction.atomic():
            # 行锁内重读当前头像路径，串行化并发替换，避免清理过期旧路径残留孤儿文件。
            current = User.objects.select_for_update().get(pk=user.pk)
            previous = current.avatar_file
            user.avatar_file = stored.path
            user.avatar_type = stored.type
            user.avatar_size = stored.size
            user.avatar_updated_at = clock.now()
            user.save(update_fields=[
                "avatar_file", "avatar_type", "avatar_size", "avatar_updated_at", "updated_at",
            ])
        if previous and previous != stored.path:
            discard_avatar(previous)
    return user


def clear_avatar(user: User) -> User:
    """清除本人头像并删除存储文件；未上传时幂等返回。

    Args:
        user: 当前用户（按会话身份，只能清除本人头像）。

    Returns:
        User: 头像字段已清空的用户对象。
    """
    with transaction.atomic():
        # 行锁内重读，与并发替换串行化，清理路径取最新提交值。
        current = User.objects.select_for_update().get(pk=user.pk)
        previous = current.avatar_file
        user.avatar_file = None
        user.avatar_type = None
        user.avatar_size = None
        user.avatar_updated_at = None
        user.save(update_fields=[
            "avatar_file", "avatar_type", "avatar_size", "avatar_updated_at", "updated_at",
        ])
    if previous:
        discard_avatar(previous)
    return user
