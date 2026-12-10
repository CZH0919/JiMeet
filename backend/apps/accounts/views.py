"""账号与开发会话的 HTTP 入口，完整请求与字段契约见 backend/design_file/api.md。"""
from collections.abc import Mapping
from ipaddress import ip_address

from django.conf import settings
from django.contrib.auth import authenticate, login, logout
from django.http import FileResponse
from django.middleware.csrf import get_token
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import ensure_csrf_cookie
from rest_framework.authentication import SessionAuthentication
from rest_framework.exceptions import ParseError, UnsupportedMediaType, ValidationError
from rest_framework.parsers import JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts import ratelimit, verification
from apps.accounts.models import User
from apps.accounts.cancellation import cancel_account
from apps.accounts.serializers import (
    AvatarUploadSerializer,
    CancelAccountSerializer,
    DevLoginSerializer,
    LoginSerializer,
    ProfileUpdateSerializer,
    RegisterSerializer,
    RegistrationEmailSerializer,
    VerifyRegistrationCodeSerializer,
    profile_data,
)
from apps.accounts.services import (
    PASSWORD_BACKEND,
    clear_avatar,
    give_privacy_consent,
    login_with_code,
    login_with_password,
    register_with_password,
    replace_avatar,
    update_profile,
)
from apps.files.storage import open_avatar
from apps.accounts.sso import DevSSOProvider
from apps.accounts.login_policy import development_login_enabled
from apps.core.errors import ErrorCode, NotFound
from apps.core.responses import created, envelope, ok
from apps.core.serializers import EmptyBodySerializer
from apps.core.views import PrivateAPIView, validate_data


def _client_ip(request) -> str:
    """取请求来源 IP 供失败限流计数。

    Args:
        request: DRF 请求。

    Returns:
        str: 直连时取对端地址；受信任的 Unix 套接字取代理覆写的客户端地址。
    """
    peer = (request.META.get("REMOTE_ADDR") or "").strip()
    if peer or not getattr(settings, "TRUST_HTTPS_PROXY", False):
        return peer
    try:
        return str(ip_address(request.META.get("HTTP_X_REAL_IP", "")))
    except ValueError:
        # 来源缺失时共用一个限流键。
        return "127.0.0.1"


def _validate_auth_payload(request, serializer_class, *, kind: str) -> dict:
    """校验认证输入，并将字段或 JSON 格式错误计入一次失败。

    CSRF 由调用方先行校验；服务层负责业务校验失败计数，避免重复累计。

    Args:
        request: 已通过 CSRF 的 DRF 请求。
        serializer_class: 注册或登录请求序列化器。
        kind: login 或 register。

    Returns:
        dict: 可传入认证服务的校验结果。

    Raises:
        BizError: 请求已受失败限流限制，返回 429。
        ParseError: 请求 JSON 无法解析，返回 400，仅按 IP 计数。
        ValidationError: 字段校验失败，返回 400，按有效邮箱键及 IP 计数。
    """
    ip = _client_ip(request)
    ratelimit.check_limit(scope="ip", value=ip, kind=kind)
    email = ""
    try:
        data = request.data
        email = ratelimit.normalize_email_key(data.get("email") if isinstance(data, Mapping) else None)
        ratelimit.check_limit(scope="email", value=email, kind=kind)
        serializer = serializer_class(data=data)
        serializer.is_valid(raise_exception=True)
    except (ParseError, ValidationError):
        ratelimit.record_auth_failure(email=email, ip=ip, kind=kind)
        raise
    return serializer.validated_data


@method_decorator(ensure_csrf_cookie, name="dispatch")
class CsrfView(APIView):
    """公开的 CSRF token 获取入口。"""

    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):
        """GET /api/v1/auth/csrf：获取 CSRF 令牌。

        Args:
            request: 公开请求，可在登录前调用。

        Returns:
            Response: HTTP 200，data.csrf_token 为可放入请求头的令牌，同时设置 CSRF Cookie。
        """
        return ok({"csrf_token": get_token(request._request)})


class EmailAuthAPIView(APIView):
    """公开邮箱认证接口的 JSON、匿名 CSRF 校验及响应缓存策略。"""

    authentication_classes = []
    permission_classes = [AllowAny]
    parser_classes = [JSONParser]

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        SessionAuthentication().enforce_csrf(request._request)
        if request.method == "POST" and self.get_content_negotiator().select_parser(request, request.parsers) is None:
            raise UnsupportedMediaType(request._request.content_type)

    def finalize_response(self, request, response, *args, **kwargs):
        response = super().finalize_response(request, response, *args, **kwargs)
        response["Cache-Control"] = "private, no-store"
        return response


class RegistrationCodeView(EmailAuthAPIView):
    """公开发码入口，受理响应不区分邮箱是否已注册。"""

    def post(self, request):
        """接收 email，返回验证码有效秒数及重发冷却秒数。超限返回 429，投递失败返回 503。"""
        serializer = RegistrationEmailSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        verification.send_registration_code(
            email=serializer.validated_data["email"], ip=_client_ip(request), session=request._request.session,
        )
        return ok({
            "expires_in": int(verification.CODE_TTL.total_seconds()),
            "resend_after": int(verification.RESEND_INTERVAL.total_seconds()),
        })


class VerifyRegistrationCodeView(EmailAuthAPIView):
    """验证原会话的注册验证码。新邮箱取得一次建号资格，已有账号仅返回登录提示。"""

    def post(self, request):
        """接收 email 和六位字符串 code，返回资格有效秒数及是否已注册。

        无效或失效的验证码返回 400；验码成功且邮箱已注册时 `account_exists`
        为 true、`expires_in` 为 0，提示“已注册，请登录”，不建号、不自动登录。
        """
        serializer = VerifyRegistrationCodeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        account_exists = verification.verify_registration_code(
            **serializer.validated_data, session_key=verification.registration_session_key(request._request.session),
        )
        return ok({
            "expires_in": 0 if account_exists else int(verification.GRANT_TTL.total_seconds()),
            "account_exists": account_exists,
        })


class RegisterView(EmailAuthAPIView):
    """持已核验的会话注册普通账号并建立登录态。"""

    def post(self, request):
        """POST /api/v1/auth/register：注册普通账号并建立会话。

        Args:
            request: JSON 必填 email、password、password_confirm、name、role，可选 nickname；
                须携带已核验该邮箱的会话和匹配的 CSRF 令牌。

        Returns:
            Response: HTTP 201，data 为本人资料；建立 Session 并轮换 CSRF 令牌，
                响应禁止缓存。

        Raises:
            PermissionDenied: CSRF 校验失败，返回 403。
            ValidationError: 输入字段不合法，返回 400。
            ValidationFailed: 邮箱冲突或密码不合规，返回 400。
            BizError: 失败限流，返回 429 RATE_LIMITED。
        """
        data = _validate_auth_payload(request, RegisterSerializer, kind=ratelimit.KIND_REGISTER)
        user = register_with_password(
            session_key=verification.registration_session_key(request._request.session), ip=_client_ip(request), **data,
        )
        login(request._request, user, backend=PASSWORD_BACKEND)
        return created(profile_data(user))


class LoginSendCodeView(EmailAuthAPIView):
    """公开登录发码入口，受理响应不区分邮箱是否已注册。"""

    def post(self, request):
        """POST /api/v1/auth/login/send-code：投递登录验证码。

        验证码绑定用途、邮箱和会话，5 分钟有效；与注册验证码共享同邮箱
        60 秒重发间隔及发送额度。超限返回 429，投递失败返回 503。
        """
        serializer = RegistrationEmailSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        verification.send_login_code(
            email=serializer.validated_data["email"], ip=_client_ip(request), session=request._request.session,
        )
        return ok({
            "expires_in": int(verification.CODE_TTL.total_seconds()),
            "resend_after": int(verification.RESEND_INTERVAL.total_seconds()),
        })


class LoginView(EmailAuthAPIView):
    """邮箱登录公开入口，密码或验证码二选一，匿名请求强制校验 CSRF。"""

    def post(self, request):
        """POST /api/v1/auth/login：凭邮箱加密码或邮箱加验证码建立会话。

        密码登录：不存在邮箱、错误或不可用密码统一 401；凭据正确但停用 403。
        验证码登录：仅建立已注册、启用账号的会话；验证码错误、过期或串用 400
        并沿用错码限制，成功后一次性消费。SMTP 故障不影响密码登录及已有会话。

        Args:
            request: JSON 必填 email，password 与 code 恰好提供一种；匿名请求也须
                通过 CSRF 校验。

        Returns:
            Response: HTTP 200，data 为本人资料；建立 Session 并轮换 CSRF 令牌，
                响应禁止缓存。

        Raises:
            PermissionDenied: CSRF 校验失败，返回 403。
            ValidationError: 字段不合法或两种凭据未二选一，返回 400。
            ValidationFailed: 验证码错误、过期或串用，返回 400。
            BizError: 凭据不合法 401 AUTH_FAILED；失败限流 429 RATE_LIMITED。
            Forbidden: 账号已停用，返回 403。
        """
        data = _validate_auth_payload(request, LoginSerializer, kind=ratelimit.KIND_LOGIN)
        session_key = verification.registration_session_key(request._request.session)
        if "code" in data:
            user = login_with_code(
                email=data["email"], code=data["code"], session_key=session_key, ip=_client_ip(request),
            )
            login(request._request, user, backend=PASSWORD_BACKEND)
        else:
            user = login_with_password(email=data["email"], password=data["password"], ip=_client_ip(request))
            login(request._request, user)
        return ok(profile_data(user))


class DevLoginView(APIView):
    """开发登录需满足环境开关与 CSRF；独立测试环境还检查编号白名单。"""

    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        """POST /api/v1/auth/dev-login：建立开发身份会话。

        同一编号复用账号；新编号创建开发身份，仅用于联调，不证明学校身份或邮箱归属。

        Args:
            request: JSON 必填 real_id，可选 name、email；匿名请求也必须提供匹配的 CSRF Cookie 与令牌。

        Returns:
            Response: HTTP 200，data 为本人资料；建立 Session 并轮换 CSRF 令牌。

        Raises:
            NotFound: 当前环境不允许开发登录，返回 404。
            PermissionDenied: CSRF 校验失败，返回 403。
            ValidationError: 输入字段不合法，返回 400。
            BizError: 身份冲突返回 401 AUTH_FAILED，停用账号返回 403。
        """
        # 路由之外再次校验，避免运行期配置改变后入口仍可使用。
        if not development_login_enabled():
            raise NotFound()
        # 匿名登录不会触发 SessionAuthentication 的默认 CSRF 检查，显式补上。
        SessionAuthentication().enforce_csrf(request)
        serializer = DevLoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        if getattr(settings, "STAGING_LOGIN_ENABLED", False):
            if serializer.validated_data["real_id"] not in settings.STAGING_LOGIN_IDS:
                from apps.core.errors import Forbidden
                raise Forbidden("请使用团队分配的测试编号")
        identity = DevSSOProvider().exchange(serializer.validated_data)
        user = authenticate(request=request._request, identity=identity)
        login(request._request, user)
        return ok(profile_data(user))


class LogoutView(APIView):
    """结束当前已认证会话。"""

    def post(self, request):
        """POST /api/v1/auth/logout：注销当前会话。

        Args:
            request: 已认证且通过 CSRF 的请求，不要求业务字段。

        Returns:
            Response: HTTP 200、data=None；原会话不再可用于访问本人资料。
        """
        logout(request._request)
        return ok()


class MeView(PrivateAPIView):
    """当前用户资料读取与更新。"""

    def get(self, request):
        """GET /api/v1/me：读取本人资料。

        Args:
            request: 已认证请求，不接受 URL 查询参数。

        Returns:
            Response: HTTP 200，data 为 profile_data 定义的本人资料，包含姓名、邮箱和隐私确认状态。
        """
        return ok(profile_data(request.user))

    def patch(self, request):
        """PATCH /api/v1/me：修改本人昵称或邮件偏好兼容字段，不触发发信。

        Args:
            request: JSON 可含 nickname、email_notify_enabled，不接受 URL 查询参数；空对象表示不修改。

        Returns:
            Response: HTTP 200，data 为修改后的本人资料，响应禁止缓存。

        Raises:
            ValidationError: 未知/只读字段或字段值不合格，返回 400。
            ValidationFailed: 账号服务拒绝昵称或通知开关，返回 400。
        """
        serializer = ProfileUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = update_profile(request.user, **serializer.validated_data)
        return ok(profile_data(user))

    def delete(self, request):
        """注销登录者本人账号，并终止当前会话。

        Args:
            request: 须通过会话及 CSRF 校验，JSON 中 confirm 必须为布尔值 true。

        Returns:
            Response: 200，data 为 null。其他设备随后访问时须重新认证。

        Raises:
            ValidationError: 确认字段缺失、值无效或传入了额外字段。
        """
        serializer = CancelAccountSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        cancel_account(request.user)
        logout(request._request)
        return ok()


class PrivacyConsentView(APIView):
    """个人信息处理告知确认入口。"""

    def post(self, request):
        """POST /api/v1/me/privacy-consent：确认隐私告知。

        Args:
            request: 已认证且通过 CSRF 的请求，不要求业务字段。

        Returns:
            Response: HTTP 200，data 为 privacy_consented=True 的本人资料；重复确认不刷新首次时间。
        """
        return ok(profile_data(give_privacy_consent(request.user)))


class SSOReservedView(APIView):
    """正式 SSO 登录及回调占位接口，当前均返回 HTTP 501。"""

    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):
        """GET /api/v1/auth/sso/login、GET /api/v1/auth/sso/callback：返回正式认证占位响应。

        Args:
            request: 公开请求，当前不交换票据或建立会话。

        Returns:
            Response: HTTP 501、code=INTERNAL_ERROR、message=预留、data=None。
        """
        return Response(envelope(ErrorCode.INTERNAL_ERROR, "预留"), status=501)


AVATAR_CONTENT_TYPES = {"jpeg": "image/jpeg", "png": "image/png", "webp": "image/webp"}


class AvatarView(PrivateAPIView):
    """本人头像的上传/整体替换（multipart）与删除（恢复默认展示）。"""

    parser_classes = [MultiPartParser, JSONParser]

    def post(self, request):
        """POST /api/v1/me/avatar：上传或整体替换本人头像。

        仅接收 multipart/form-data，必填单文件字段 avatar；校验格式、大小与
        文件特征（信任以特征为准）；替换成功后清理旧文件，失败保留原头像。

        Args:
            request: multipart 请求，含单个 avatar 文件。

        Returns:
            Response: HTTP 200，data 为本人资料（含头像元数据）。

        Raises:
            UnsupportedMediaType: 非 multipart 请求，返回 415。
            ValidationError: 缺失文件、重复或未知字段，返回 400。
            ValidationFailed: 头像不合规，返回 400 INVALID_AVATAR_FILE。
        """
        if request.content_type.split(";")[0].strip() != "multipart/form-data":
            raise UnsupportedMediaType(request.content_type)
        serializer = AvatarUploadSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = replace_avatar(request.user, serializer.validated_data["avatar"])
        return ok(profile_data(user))

    def delete(self, request):
        """DELETE /api/v1/me/avatar：清除本人头像；未上传时幂等。

        Args:
            request: 请求体为空或 JSON 空对象。

        Returns:
            Response: HTTP 200，data 为本人资料（avatar 为 null）。

        Raises:
            ValidationError: 提供了业务字段，返回 400。
        """
        validate_data(EmptyBodySerializer, request.data)
        user = clear_avatar(request.user)
        return ok(profile_data(user))


class AvatarDownloadView(PrivateAPIView):
    """按公开用户编号读取头像图片文件流；任意登录用户可读。"""

    def get(self, request, uid):
        """GET /api/v1/avatars/{uid}：头像图片文件流（非 JSON 信封）。

        Args:
            request: 已登录请求，不接受查询参数。
            uid: 目标用户的 32 位十六进制公开编号。

        Returns:
            FileResponse: HTTP 200 的图片流，Content-Type 按存储格式；禁止缓存。

        Raises:
            NotFound: 用户不存在、未上传头像或文件缺失，返回 404。
        """
        user = User.objects.filter(uid=uid).first()
        if user is None or not user.avatar_file:
            raise NotFound("头像不存在")
        try:
            stream = open_avatar(user.avatar_file)
        except OSError:
            raise NotFound("头像不存在") from None
        try:
            return FileResponse(
                stream, as_attachment=False,
                content_type=AVATAR_CONTENT_TYPES[user.avatar_type],
            )
        except BaseException:
            stream.close()
            raise
