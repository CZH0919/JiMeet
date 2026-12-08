# JiMeet 后端接口契约

更新日期：2026-11-23

本文是前后端对接的统一接口正文。下文接口路径统一以 `/api/v1` 为前缀，不带末尾斜杠；文件路径相对项目根目录。

## 1. 接口概览

按 HTTP 方法与路径模板计，开发登录开启时可用 54 项，关闭时可用 53 项。四种投稿审核动作合计为一个路径模板。另有两个 SSO 预留接口返回 501。

| 方法 | 路径 | 状态 |
| --- | --- | --- |
| GET | `/healthz` | 可用 |
| GET | `/auth/csrf` | 可用 |
| POST | `/auth/register/send-code` | 可用 |
| POST | `/auth/register/verify-code` | 可用 |
| POST | `/auth/register` | 可用 |
| POST | `/auth/login/send-code` | 可用 |
| POST | `/auth/login` | 可用 |
| POST | `/auth/dev-login` | 仅开发环境 |
| POST | `/auth/logout` | 可用 |
| GET | `/me` | 可用 |
| PATCH | `/me` | 可用 |
| POST | `/me/avatar` | 可用（头像上传/替换） |
| DELETE | `/me/avatar` | 可用（头像删除） |
| GET | `/avatars/{uid}` | 可用（头像图片） |
| DELETE | `/me` | 可用（本人确认注销） |
| POST | `/me/privacy-consent` | 可用 |
| GET | `/auth/sso/login` | 预留（501） |
| GET | `/auth/sso/callback` | 预留（501） |
| GET | `/tags` | 可用 |
| GET | `/recruitments` | 可用 |
| POST | `/recruitments` | 可用 |
| GET | `/recruitments/{id}` | 可用 |
| PATCH | `/recruitments/{id}` | 可用 |
| DELETE | `/recruitments/{id}` | 可用（本人删除） |
| DELETE | `/admin/recruitments/{id}` | 可用（治理删除） |
| POST | `/recruitments/{id}/close` | 可用 |
| GET | `/me/recruitments` | 可用 |
| POST | `/recruitments/{id}/applications` | 可用 |
| GET | `/recruitments/{id}/applications` | 可用 |
| GET | `/me/applications` | 可用 |
| GET | `/applications/{id}` | 可用 |
| GET | `/applications/{id}/resume` | 可用 |
| PATCH | `/applications/{id}` | 可用 |
| POST | `/applications/{id}/withdraw` | 可用 |
| POST | `/applications/{id}/accept` | 可用 |
| POST | `/applications/{id}/reject` | 可用 |
| POST | `/applications/{id}/hold` | 可用 |
| POST | `/applications/{id}/unhold` | 可用 |
| POST | `/applications/{id}/read` | 可用 |
| GET | `/notifications` | 可用 |
| GET | `/notifications/unread-count` | 可用 |
| POST | `/notifications/{id}/read` | 可用 |
| POST | `/notifications/read-all` | 可用 |
| GET | `/announcements` | 可用 |
| GET | `/announcements/{id}` | 可用 |
| POST | `/announcements` | 可用 |
| PATCH | `/announcements/{id}` | 不支持（405） |
| DELETE | `/announcements/{id}` | 可用（本人删除） |
| DELETE | `/admin/announcements/{id}` | 可用（治理删除） |
| POST | `/announcement-submissions` | 可用（投稿） |
| GET | `/me/announcement-submissions` | 可用（本人投稿） |
| GET | `/admin/announcement-submissions` | 可用（待审池） |
| POST | `/admin/announcement-submissions/{id}/{action}` | 可用（claim / release / approve / reject） |
| GET | `/users/{uid}` | 可用（对方主页） |
| GET | `/chat/conversations` | 可用 |
| POST | `/chat/conversations` | 可用（创建或复用） |
| GET | `/chat/conversations/unread-count` | 可用 |
| GET | `/chat/conversations/{id}/messages` | 可用 |
| POST | `/chat/conversations/{id}/messages` | 可用 |
| POST | `/chat/conversations/{id}/read` | 可用 |

`/applications/{id}/read` 用于确认申请修改；通知已读使用 `/notifications/{id}/read` 或 `/notifications/read-all`。

注册和验证码登录时，后端通过阿里云邮件推送（DirectMail）向 `@tongji.edu.cn` 邮箱发送验证码，并在原发码会话中校验。已有账号也可凭邮箱和密码登录。业务通知通过站内通知送达。对方主页和一对一聊天见第 10 章。学校 SSO、推荐和软删除恢复尚未提供。

### 1.1 运行约定

部署使用同源 HTTPS，生产环境关闭开发登录，会话和 CSRF Cookie 均设置 `Secure`。容器启动、迁移、健康检查、定时任务、备份恢复及验证码投递监控见[后端运行手册](../deploy/README.md)。

受控账号管理：`grant_admin` / `revoke_admin` 按邮箱授予或撤销业务管理员，锁定目标账号并与审计同事务提交，重复操作不重复记录状态变化。`init_password` 仅初始化无可用密码的账号，拒绝覆盖已有密码，复用注册的 8～128 字符及相似度策略；支持终端无回显输入或标准输入管道，不接收密码参数。三类命令失败均回滚账号变更。不提供在线授予或仅凭邮箱重设密码的入口。

## 2. 通用契约

### 2.1 请求、标识与时间

- 默认要求登录；仅健康检查、CSRF 获取、邮箱注册/登录、开发登录及 SSO 占位接口公开。学生和教师使用同一业务操作规则，管理员身份不增加申请、简历或第三人会话的读取权限。
- JSON 请求使用 `Content-Type: application/json`；上传和替换简历使用 `multipart/form-data`。文件下载成功返回文件流。
- JSON 字段使用 `snake_case`。用户仅暴露 32 位十六进制 `uid`；招募、申请、通知、标签、会话和消息使用正整数 `id`。不输出用户数据库主键、`real_id`、认证标识、私有文件路径或邮箱等无关身份信息。
- 时间为带时区的 ISO 8601 字符串，例如 `2026-11-15T18:00:00+08:00`，客户端按时间点解析；不能依赖固定时区文本。截止边界以服务端时间为准。
- 下文“省略字段”与值为 `null` 不同：无权读取的字段省略；有权读取但没有值的字段返回 `null`。列表无结果返回空数组。
- 声明输入字段的接口拒绝未知、只读字段。JSON 人数及资源 ID 接受整数，拒绝布尔值、浮点数和数字字符串；具体字段约束见各接口。
- `/me`、标签、招募、申请、私有简历、公告、通知、对方主页与聊天接口采用严格查询校验：未知或重复键返回 400。健康检查、会话辅助及 SSO 预留接口不使用查询参数。
- 资源不存在或对当前用户不可见时返回 404，具体删除与留存边界见对应接口。

### 2.2 响应信封与分页

进入 API 视图的 JSON 响应统一为：

```json
{
  "code": "OK",
  "message": "",
  "data": {},
  "request_id": "0123456789abcdef0123456789abcdef"
}
```

成功时 `code=OK`、`message` 为空字符串；无返回数据时 `data=null`。失败时 `data=null`，有校验详情时为 `{"details": {...}}`。前端依据 HTTP 状态及 `code` 判断分支，`message` 用于展示，不以其中文内容编写判断逻辑。

客户端可传 `X-Request-Id`（1～64 位字母、数字、短横线）；缺失或无效则由服务端生成。响应头 `X-Request-Id` 与信封 `request_id` 一致。

分页接口接受 `page`、`page_size`，默认 1、20，最大每页 50；省略或空串使用默认值，非正整数或超限返回 400。越界页正常返回空列表，`total` 为权限过滤后的总数：

```json
{
  "code": "OK",
  "message": "",
  "data": {"items": [], "page": 1, "page_size": 20, "total": 0},
  "request_id": "0123456789abcdef0123456789abcdef"
}
```

**例外**：未命中路由的 404、Django 中间件或反向代理直接拒绝的请求可能不是 JSON；下载成功也不是信封。客户端先检查 HTTP 状态与 `Content-Type`，不能对所有响应直接调用 `json()`。开发登录开关关闭而未注册路由时适用此例外；已经注册但运行时开关关闭时，视图返回 JSON 404 `NOT_FOUND`。

### 2.3 错误码

| code | HTTP | 契约含义 |
| --- | --- | --- |
| OK | 200 / 201 | 读取/更新成功，或资源创建成功 |
| UNAUTHENTICATED | 401 | 未登录或会话失效 |
| AUTH_FAILED | 401 | 登录凭据不合法（不存在邮箱、错误或不可用密码统一返回，不泄露账号是否存在）、开发身份不合法、身份或邮箱冲突 |
| FORBIDDEN | 403 | 无权执行操作、CSRF 校验失败或账号停用 |
| NOT_FOUND | 404 | 资源不存在、已删除或对访问者不可见 |
| VALIDATION_ERROR | 400 | 字段、查询参数或 JSON 格式错误 |
| VALIDATION_ERROR | 415 | 请求使用了该接口不支持的媒体类型 |
| METHOD_NOT_ALLOWED | 405 | 路径存在，但不支持该方法 |
| RATE_LIMITED | 429 | 注册或登录失败次数超限，或触发验证码发送限额、聊天发送暂停，到期后可重试 |
| SUBMISSION_LIMIT_EXCEEDED | 409 | 公告投稿数已达上限（上海自然日 5 条或同时待审 5 条，均含本次提交） |
| SUBMISSION_LOCKED | 409 | 投稿领取冲突：他人领取中，或审核时领取已交回、已到期、操作人或领取批次不匹配 |
| SUBMISSION_ALREADY_PROCESSED | 409 | 投稿已通过或已驳回，不能重复处理 |
| EMAIL_DELIVERY_UNAVAILABLE | 503 | 注册或登录验证码投递失败，提示“邮件发送服务暂时不可用，请稍后重试” |
| PRIVACY_NOT_CONSENTED | 403 | 未确认个人信息处理告知，不能提交申请 |
| SELF_APPLICATION_FORBIDDEN | 403 | 不能申请本人发布的招募 |
| RECRUITMENT_NOT_OPEN | 409 | 当前不允许新投递 |
| RECRUITMENT_NOT_EDITABLE | 409 | 当前不允许编辑、关闭或按发布者身份删除 |
| RECRUITMENT_FULL | 409 | 已满员，不能再接受申请 |
| PROCESSING_WINDOW_CLOSED | 409 | 已关闭且到达七天处理边界 |
| HEADCOUNT_BELOW_ACCEPTED | 409 | 人数上限低于已接受人数 |
| DUPLICATE_APPLICATION | 409 | 对同一招募已有未撤回申请 |
| APPLICATION_NOT_PROCESSING | 409 | 申请已不是处理中，不能执行该状态操作 |
| INVALID_RESUME_FILE | 400 | 文件校验失败；`data.details.reason` 为 `type`、`size` 或 `signature` |
| INTERNAL_ERROR | 500 / 501 / 503 | 内部异常 / 已注册的功能占位 / 健康检查数据库不可用 |
| SSO_UNAVAILABLE | 503 | 正式 SSO 故障预留码，当前不使用 |

400 示例：

```json
{
  "code": "VALIDATION_ERROR",
  "message": "参数校验失败",
  "data": {"details": {"max_headcount": "人数须为 1 至 200 的整数"}},
  "request_id": "0123456789abcdef0123456789abcdef"
}
```

`details` 的字段值可能是字符串或字符串数组，前端需兼容。无权读取他人申请或通知时返回 404；对象可见但动作身份错误时返回 403。状态冲突才返回 409，不利用业务错误泄露不可见对象的状态。

## 3. 会话与前端开发联调

### 3.1 默认使用同源开发代理

前端统一请求相对路径 `/api/v1/...`，由前端开发服务器代理至配置的后端服务，不在页面中硬编码后端地址。代理保留路径、`Host`、`Origin` 和 Cookie，并原样转发 `Set-Cookie`；代理目标通过环境配置指定。

使用 Vite 开发代理时，可将以下配置合入前端工程：

```javascript
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  if (!env.DEV_API_TARGET) {
    throw new Error('请配置 DEV_API_TARGET 为后端服务的 origin');
  }
  return {
    server: {
      strictPort: true,
      proxy: {
        '/api/v1': {
          target: env.DEV_API_TARGET,
          changeOrigin: false,
        },
      },
    },
  };
});
```

`DEV_API_TARGET` 只供开发服务器使用，不是浏览器请求前缀。浏览器通过同一前端 origin 完成全部调用；本机开发固定使用同一种主机名，不在 `localhost` 和 IP 地址之间切换会话。现有开发配置允许本机主机名，其他部署主机另行配置。

保留 Host 后，浏览器 Origin 与 Django 看到的请求 origin 一致，通常无需 `CSRF_TRUSTED_ORIGINS`。若代理必须改写 Host，则后端应仅将实际前端 origin（含协议与端口）加入该环境变量；重启后端使配置生效。**仅配置 CSRF 信任来源不等于启用 CORS**。同源代理保留 CSRF 保护；跨域部署需另外配置 CORS，生产环境还需核验 HTTPS 与代理设置。

参考：[Vite 开发代理](https://vite.dev/config/server-options#server-proxy)、[Django CSRF 来源校验](https://docs.djangoproject.com/en/6.1/ref/csrf/)。

### 3.2 Session、CSRF 与隐私确认顺序

1. `GET /auth/csrf` 获取 `data.csrf_token` 并接收 `csrftoken` Cookie。
2. 新注册依次调用 4.3 节的发码、验码、建号接口。已有账号调用 `POST /auth/login`，凭邮箱加密码或邮箱加验证码（先经 4.4.1 发码）。所有写请求携带 Cookie 和 `X-CSRFToken`。
3. 发码成功时浏览器保存匿名 `sessionid`。注册或登录成功后再次 `GET /auth/csrf` 刷新令牌，继续使用服务器设置的会话 Cookie。
4. `GET /me` 读取本人身份及 `privacy_consented`。**只有用户明确确认告知后**才调用 `POST /me/privacy-consent`；登录不等于同意，不能自动确认。
5. 后续 POST/PATCH/DELETE 携带当前 CSRF 令牌。退出后丢弃前端缓存的本人资料；再次登录重新走上述流程。

`sessionid` 为 HttpOnly Cookie，前端不读取、不复制到请求体或本地存储；`fetch` 使用 `credentials: 'same-origin'`。接口返回的 masked CSRF token 和当前 `csrftoken` Cookie 值均可用于请求头，但登录前的旧令牌不可继续使用。实际规则见 [Django CSRF 文档](https://docs.djangoproject.com/en/6.1/ref/csrf/)。

验码返回 `account_exists: true` 时引导用户登录。仅在返回 `false` 时展示设置密码、确认密码及填写身份的注册表单。清除 Cookie、切换浏览器或退出会话后，注册须重新发码、验码。开发登录仅用于隔离调试。

浏览器调用示例：

```javascript
const API_BASE = '/api/v1';
let csrfToken;

async function api(path, { method = 'GET', json } = {}) {
  const headers = { Accept: 'application/json' };
  if (json !== undefined) headers['Content-Type'] = 'application/json';
  if (['POST', 'PATCH', 'DELETE'].includes(method)) {
    headers['X-CSRFToken'] = csrfToken;
  }
  const response = await fetch(`${API_BASE}${path}`, {
    method, headers, credentials: 'same-origin',
    body: json === undefined ? undefined : JSON.stringify(json),
  });
  if (!response.headers.get('Content-Type')?.includes('application/json')) {
    throw new Error(`非 JSON 响应：HTTP ${response.status}`);
  }
  const payload = await response.json();
  if (!response.ok || payload.code !== 'OK') {
    throw new Error(`${payload.code}: ${payload.message} (${payload.request_id})`);
  }
  return payload.data;
}

async function sendRegistrationCode(email) {
  csrfToken = (await api('/auth/csrf')).csrf_token;
  return api('/auth/register/send-code', { method: 'POST', json: { email } });
}

async function verifyRegistrationCode(email, code) {
  return api('/auth/register/verify-code', { method: 'POST', json: { email, code } });
}

async function completeRegistration({ email, password, password_confirm, name, role, nickname }) {
  const profile = await api('/auth/register', {
    method: 'POST', json: { email, password, password_confirm, name, role, nickname },
  });
  csrfToken = (await api('/auth/csrf')).csrf_token;
  return profile;
}

// 仅在用户主动确认个人信息处理告知后调用。
async function confirmPrivacyConsent() {
  return api('/me/privacy-consent', { method: 'POST' });
}
```

## 4. 基础与账号接口

### 4.1 GET /healthz（公开）

数据库正常：200，`data={"status":"ok"}`；数据库不可用：503 `INTERNAL_ERROR`、`message="数据库不可用"`、`data=null`。不返回连接参数或底层异常。

### 4.2 GET /auth/csrf（公开）

200，`data={"csrf_token":"..."}`，同时设置 `csrftoken` Cookie。令牌为不透明字符串，不校验其固定文本长度，不写入业务日志。

### 4.3 邮箱验证码注册

三个接口仅接收 `application/json`，不支持的媒体类型返回 415。匿名请求也强制 CSRF，失败返回 403。邮箱最长 254 字符，去除首尾空白并转小写后，完整域名必须为 `tongji.edu.cn`。注册接口响应采用统一信封和 `Cache-Control: private, no-store`。

#### 4.3.1 POST /auth/register/send-code

请求为 `{"email":"student@tongji.edu.cn"}`。首次受理建立匿名会话。成功返回 HTTP 200，`data={"expires_in":300,"resend_after":60}`。两项单位均为秒，分别表示验证码有效期（5 分钟）与重发间隔。该响应表示请求已受理。已注册邮箱得到相同受理响应并照常投递验证码，不变更账号；此时不提示是否已注册，重复注册提示在验码成功后给出。

同一邮箱 60 秒内只受理一次。默认滚动限额为单邮箱 10 次/24 小时、单来源 IP 20 次/小时、全局 100 次/24 小时。直连时按连接来源地址计数；生产代理通过专用 Unix 套接字连接，并覆盖 `X-Real-IP` 为实际客户端地址。预占额度后才尝试投递，投递失败也计入本次额度。超限返回 429 `RATE_LIMITED`，邮件服务不可用返回 503 `EMAIL_DELIVERY_UNAVAILABLE`。同一会话对同一邮箱成功重发后仅最新验证码可用，旧注册资格也随之失效。

#### 4.3.2 POST /auth/register/verify-code

请求为 `{"email":"student@tongji.edu.cn","code":"012345"}`。`code` 是六位 ASCII 数字**字符串**，保留前导零。须使用发码时的邮箱和会话。验证码自发码预约起 5 分钟有效。成功返回 HTTP 200，`data={"expires_in":600,"account_exists":false}`：`expires_in` 表示该会话自核验起 10 分钟内可完成一次注册，此时尚未创建账号或登录。

验码成功后服务端才提示邮箱是否已注册：`account_exists` 为 `true` 时 `expires_in` 为 `0`，前端提示“已注册，请登录”，服务端仅在原会话中保留 10 分钟的已注册提示，不签发建号资格。此时提交建号返回 400，`data.details.email` 提示登录，超时后提示重新验证。发码响应与验码失败响应均不区分是否已注册。

错误、过期、已使用或不匹配的验证码返回 400 `VALIDATION_ERROR`，详见 `data.details.code`。在匹配的有效验证码上连续输错 5 次后该码作废。核验资格由服务端保存，前端在同一会话中显示密码设置表单即可。

#### 4.3.3 POST /auth/register

在验码成功后提交以下字段。

| 字段 | 必填 | 约束 |
| --- | --- | --- |
| email | 是 | 合法邮箱，最多 254 字符；去首尾空白并按小写规范化后，域名须精确等于 `tongji.edu.cn` |
| password | 是 | 8～128 字符；须通过 Django 密码验证器（与邮箱/姓名不相似、非常见弱密码、非纯数字） |
| password_confirm | 是 | 与 `password` 完全一致 |
| name | 是 | 去首尾空白后 1～32 字；仅作未核验展示信息，不作授权依据 |
| nickname | 否 | 1～32 字；缺省由服务端生成 `同学_` + 随机字符，不取自真实姓名或邮箱前缀 |
| role | 是 | `student` 或 `teacher`，必填展示与称谓标签，注册后本人不可修改，不作授权依据 |

行为与错误：

- 成功 201：创建普通账号（`is_admin=false`、`privacy_consented=false`）、建立会话并轮换会话键与 CSRF 令牌；返回本人资料（字段同 `GET /me`），不返回密码摘要或内部认证标识（`real_id`、`sso_subject` 等）。内部兼容标识由服务端生成，客户端不可指定。
- 未知字段或携带 `is_admin`、`is_staff` 等权限字段：400 `VALIDATION_ERROR`，不建账号、不赋权；资料接口同样拒绝客户端授予管理员权限。
- 两次密码不一致：400 `VALIDATION_ERROR`，`data.details.password_confirm` 提示。
- 无匹配资格、已消费或资格过期返回 400 `VALIDATION_ERROR`，`data.details.verification` 提示重新验证。建号时撞邮箱唯一约束（含大小写变体与并发注册）返回 400，`data.details.email` 提示“该邮箱已注册，请登录”。两者均不覆盖已有账号、不自动登录已有账号。
- 邮箱或密码不合规：400 `VALIDATION_ERROR`，`details` 指明字段规则。
- 失败限流与 CSRF 校验同 4.4 口径；超限 429 `RATE_LIMITED`。
- 资格消费与建号在同一事务内完成。密码不合规可在资格有效期内更正并重试。响应和日志不展示验证码、密码或会话凭据。

### 4.4 登录（公开，强制 CSRF）

密码登录与验证码登录均要求邮箱域名精确为 `tongji.edu.cn`，忽略大小写。两个登录接口仅接收 `application/json`，媒体类型不受支持返回 415。匿名请求同样校验 CSRF，令牌无效返回 403。成功及错误响应均带 `Cache-Control: private, no-store`。

#### 4.4.1 POST /auth/login/send-code

请求为 `{"email":"student@tongji.edu.cn"}`。投递登录验证码，绑定用途、邮箱和会话，5 分钟有效。受理响应为 `data={"expires_in":300,"resend_after":60}`，对已注册与未注册邮箱一致（发码不提示注册状态，语义同 4.3.1）。验证码与注册验证码共享同邮箱 60 秒重发间隔及发送额度（4.3.1 的滚动限额与 429/503 口径相同）。

#### 4.4.2 POST /auth/login

请求为 JSON，`password` 与 `code` 恰好提供一种：

| 字段 | 必填 | 约束 |
| --- | --- | --- |
| email | 是 | 同注册的邮箱规范化规则 |
| password | 二选一 | 字符串，1～128 字符 |
| code | 二选一 | 六位 ASCII 数字字符串，保留前导零 |

行为与错误：

- 成功 200：建立会话并轮换会话键与 CSRF 令牌，返回本人资料。
- 密码登录：不存在邮箱、错误密码、不可用密码统一 401 `AUTH_FAILED`，提示一致，不泄露账号是否存在；凭据正确但账号已停用 403 `FORBIDDEN`，不建立会话。
- 验证码登录：验证码绑定发码时的用途、邮箱和会话，成功后一次性消费；仅建立已注册、启用账号的会话。错误、过期、已消费或会话不匹配的验证码返回 400 `VALIDATION_ERROR`（`data.details.code`），连续输错 5 次该码作废；验证码正确但账号不存在或不可用返回 401 `AUTH_FAILED`，账号停用返回 403。串用注册验证码不能登录（用途隔离）。
- `password` 与 `code` 同时提供或同时缺失：400 `VALIDATION_ERROR`。
- SMTP 故障不影响密码登录与已有会话；邮件服务不可用时不返回验证码登录的投递承诺（4.4.1 返回 503）。
- **失败限流**：注册与登录分别计数；邮箱与来源 IP 的键均只保存 SHA-256 摘要。窗口为 600 秒，同一邮箱键累计 5 次或同一 IP 键累计 20 次失败后返回 429 `RATE_LIMITED`，窗口滑过后恢复；成功注册或登录清除对应操作的邮箱键计数。字段校验、密码策略、重复注册及认证失败（含验证码错误）均计数，每次失败对有效邮箱键与 IP 各累计一次；邮箱缺失或不可解析、JSON 格式错误只按 IP 计数。CSRF 或不支持的媒体类型被拒绝时不计入认证失败。计数落库，并发失败不丢计数。
- 匿名请求同样强制 CSRF 校验；失败不写入会话。

### 4.5 POST /auth/dev-login（公开，仅开发环境）

请求为 JSON；仅 `DEBUG` 与 `ALLOW_DEV_LOGIN` 同时为真时可用，匿名登录也强制校验 CSRF。首次使用编号自动创建开发身份，重复使用同一编号复用账号；该入口仅用于开发身份联调。

| 字段 | 必填 | 约束 |
| --- | --- | --- |
| real_id | 是 | 1～32 位字母、数字、下划线或短横线 |
| name | 否 | 非空字符串，最多 32 字；省略时取编号 |
| email | 否 | 合法邮箱，最多 254 字符；省略时生成 `<real_id>@tongji.edu.cn`，域名须在配置白名单内 |

未知字段、空值或格式错误返回 400；邮箱域名或身份冲突返回 401 `AUTH_FAILED`；停用账号返回 403。开发身份中以 `t`/`T` 开头的编号映射为教师，其余为学生；新账号不会自动获得管理员权限。默认昵称为 `同学_` 加随机字符，不使用真实姓名。

200 返回本人资料，与 `GET /me` 相同；已有账号再次登录不借请求字段修改资料。管理员测试身份由受控后台配置，不接受前端提交 `is_admin`。

### 4.6 GET /me、PATCH /me

`GET /me`、`PATCH /me` 均不接受 URL 查询参数。通过会话认证（写请求还需 CSRF 校验）后，未知或重复查询键返回 400 `VALIDATION_ERROR`，不执行资料更新。两种请求的响应均设置 `Cache-Control: private, no-store`。

`GET /me`：200 返回本人资料。字段集合如下：

```json
{
  "uid": "0123456789abcdef0123456789abcdef",
  "nickname": "山间清风",
  "name": "陈同学",
  "role": "student",
  "is_admin": false,
  "email": "student@tongji.edu.cn",
  "email_notify_enabled": true,
  "privacy_consented": false,
  "avatar": null
}
```

`avatar` 为头像元数据或 `null`（未上传，默认头像由前端渲染）；已上传时为 `{"type": "png", "size": 12345, "updated_at": "..."}`（格式、字节数、最近上传时间），不返回存储路径与原始文件名。

`PATCH /me` 仅接受 `application/json` 请求体中的 `nickname`、`email_notify_enabled`，可只提供一项；允许 `{}` 原样返回资料。昵称去首尾空白后为 1～32 字；通知开关必须是 JSON 布尔值，字符串、数字及 `null` 不接受。只读字段与未知字段返回 400，成功返回更新后的本人资料。

`name`、`email` 只用于本人资料；招募发布者按业务关系可见的申请人姓名另按第 6 节裁剪，不能据此提供通用用户隐私查询接口。`email_notify_enabled` 不影响注册验证码或站内通知。

### 4.7 POST /me/privacy-consent、POST /auth/logout

两者都要求登录及 CSRF，不要求业务请求体。隐私确认返回本人资料，`privacy_consented=true`；重复确认保持首次确认时间。登出返回 200、`data=null`，原会话随后访问 `/me` 返回 401。

### 4.8 GET /auth/sso/login、GET /auth/sso/callback（预留）

当前均返回 501，`code=INTERNAL_ERROR`、`message="预留"`、`data=null`。注册须验证同济邮箱，已有账号可凭密码或邮箱验证码登录。

### 4.9 DELETE /me（本人注销）

前端应展示注销影响并取得本人明确确认，再使用当前 Session Cookie 和 CSRF 令牌，按以下 JSON 提交。

```json
{"confirm": true}
```

成功返回 200，`data=null`。若服务无法安全撤销旧核验资格，会返回 503 并回滚注销。仅在成功后，客户端清空本人资料和聊天缓存，返回登录页。未登录为 401，CSRF 无效为 403，缺少确认、传入 `false`、字符串或额外字段为 400。请求仅作用于当前登录账号。退出登录仍使用 `POST /auth/logout`。

- 注销立即使全部设备上的原账号会话、该邮箱的旧验证码与建号资格失效。原邮箱可重新验码注册，取得独立的普通账号。旧账号的姓名、昵称、邮箱、编号、密码及权限不再用于认证或联系。
- 本人仍开放的招聘关闭。无人继续审核的申请终止处理并通知申请人，已有录取保留。本人投出的申请在留存期内保留原编号，申请人显示为“已注销用户”。处理中（含暂留）转已撤回，已接受转已失效，两种变更分别通知发布者一次。已拒绝、已撤回、已失效保持原状态。立即清除身份关联、说明及简历。已占名额保留，已满员招聘继续满员。
- 已发布的招聘及公告可显示“已注销用户”，其公开资料中 `uid`、`role` 为 null。前端隐藏联系入口。本人投稿及发出的聊天正文清除。其他参与者仍可读自己在留存期内发出的消息，此时 `recipient_uid` 为 null。不得将旧会话移交新账号。

### 4.9 用户头像（POST/DELETE /me/avatar、GET /avatars/{uid}）

头像属个人信息处的用户自主展示图片，仅后端契约；前端上传控件与默认头像渲染不在本章范围。详细需求与验收见 `Project_Progress_Record/Sprint3_User_Avatar_Upload/Plan/user_avatar_upload_requirements.md`。

**POST /me/avatar**（已登录）：仅接收 `multipart/form-data`（否则 415），必填单文件字段 `avatar`；重复字段、多文件、未知字段 400。服务端按文件特征校验格式（JPEG/PNG/WebP，特征须与扩展名声明一致），非空且不超过 2 MiB（2,097,152 字节）；不合规 400 `INVALID_AVATAR_FILE`（`data.details.reason` 为 `type`/`size`/`signature`）。上传或整体替换：服务端生成随机文件名存储（不保留原始文件名），替换成功提交后清理旧文件，失败保留原头像并清理半成品。成功 200，`data` 为本人资料（含 `avatar`）。

**DELETE /me/avatar**（已登录）：请求体为空或 `{}`；清除本人头像并删除文件，未上传时幂等 200。成功 `data` 为本人资料（`avatar=null`）。

**GET /avatars/{uid}**（已登录）：按 32 位十六进制公开用户编号返回头像图片文件流（非 JSON 信封），`Content-Type` 为 `image/jpeg`/`image/png`/`image/webp`；用户不存在、未上传或文件缺失 404。头像为对外展示信息，任意登录用户可读；仅本人可上传/删除（按会话身份，管理员无额外读写权），读取不写访问审计。

三个接口均不缓存（`Cache-Control: private, no-store`）。

## 5. 招募接口

### 5.1 标签与枚举

`GET /tags` 返回 200、`data={"items":[{"id":1,"name":"计算机"}]}`。仅返回启用标签，按 `sort_order, id` 升序，不分页；已有招募引用的停用标签仍可显示名称。

新建和编辑支持 `competition`（竞赛组队）、`activity`（校内活动）。历史实验室实习记录在列表、详情和申请关联摘要中均显示为 `activity`。招募状态为 `open`（进行中）、`full`（已满员）、`closed`（已关闭）；删除状态由 `is_deleted` / `deleted_at` 表示。

### 5.2 招募请求字段

创建用 JSON；PATCH 只更新提供的字段，至少提供一个可写字段。未列出的字段均不可写，身份与状态由服务端决定。

| 字段 | POST | PATCH / 约束 |
| --- | --- | --- |
| title | 必填 | 去首尾空白后 1～100 字 |
| type | 必填 | `competition` 或 `activity`，提交 `internship` 返回 400 |
| description | 必填 | 去首尾空白后 1～5000 字的纯文本，不解释为 HTML |
| note | 可省略，默认 null | 发布者的招聘补充说明，最多 1000 字。PATCH 省略时保留原值，传 null、空串或纯空白时清空。申请人投递时的同名字段属于该次申请 |
| announcement_id | 可省略或传 null | 发布时可选一条已发布、未删除的公告。编号无效返回 400；PATCH 不接受此字段，修改其他字段时保留关联。 |
| tag_ids | 必填 | 非空、不重复的正整数数组；每项须为当前启用标签 ID |
| min_headcount | 可省略，默认 null | null 或正整数，非空时须不大于 max_headcount |
| max_headcount | 必填 | 1～200 的整数；更新后不得低于 accepted_count |
| deadline | 必填 | 带时区；严格晚于操作时刻，且不晚于该时刻加一个日历年，闰日回退至次年的 2 月 28 日 |

PATCH 时用“已有值 + 提交值”一起验证人数范围；`min_headcount=null` 清空下限，省略则不变。`tag_ids` 提交后整体替换，省略则保留，包括已有的停用标签关联。不得提交 `publisher`、`accepted_count`、`status`、`deleted_at` 等只读字段。

请求示例；调用时须将截止时间替换为符合当时窗口的时间：

```json
{
  "title": "软件工程竞赛组队",
  "type": "competition",
  "description": "招募熟悉 Python 的队员共同完成竞赛项目。",
  "tag_ids": [1],
  "announcement_id": 42,
  "min_headcount": 2,
  "max_headcount": 3,
  "deadline": "2026-11-15T18:00:00+08:00"
}
```

### 5.3 招募响应字段

下述类型名用于描述响应 JSON 结构。

| 数据结构 | 字段 |
| --- | --- |
| PublicUser | `uid`、`nickname`、`role`；已注销的发布者以匿名资料展示，`uid`、`role` 为 null。不含用户数据库主键、姓名或邮箱 |
| Tag | `id`、`name` |
| RecruitmentSummary | `id`、`title`、`type`、`tags: Tag[]`、`min_headcount`（可空）、`max_headcount`、`accepted_count`、`status`、`is_deleted`、`deadline`、`publisher: PublicUser`、`created_at`、`updated_at` |
| RecruitmentDetail | Summary 全部字段，加 `description`、`note`（可空）、`announcement_id`（无关联或公告已删除时为 null）、`closed_at` / `full_at` / `close_reason`（可空）、`my_application`（可空）、`permissions`；仅发布者另有 `application_counts` |

`my_application` 为本人最近一次可见申请的 `{id, status}`，没有可见申请时为 null。`application_counts` 返回五种状态的数量，清理前汇总留存的申请及历史匿名统计，清理后使用最终快照。已录取者注销后的条目计入 invalid，已占名额仍计入 `accepted_count`。

`permissions` 为 `can_apply`、`can_edit`、`can_close`、`can_delete`、`can_govern_delete`、`can_view_applications` 布尔值，以及 `apply_blocked_reason`（可空）。投递被阻止时，原因按本人投递、隐私未确认、投递窗口关闭、已有未撤回申请的校验顺序，取对应业务错误码。前端用于按钮展示；写请求必须重新鉴权及校验，不能信任客户端传来的权限。

普通招募列表及详情排除已删除记录，返回的 `is_deleted=false`。申请历史通过自己的招募摘要表达删除状态，不因招募详情 404 而丢失申请记录。

招募详情 `data` 示例：当前用户为已确认隐私告知、尚未申请的普通浏览者。

```json
{
  "id": 101,
  "title": "软件工程竞赛组队",
  "type": "competition",
  "tags": [{"id": 1, "name": "计算机"}],
  "min_headcount": 2,
  "max_headcount": 3,
  "accepted_count": 0,
  "status": "open",
  "is_deleted": false,
  "deadline": "2026-11-15T18:00:00+08:00",
  "publisher": {"uid": "11111111111111111111111111111111", "nickname": "项目发起人", "role": "student"},
  "created_at": "2026-10-26T09:00:00+08:00",
  "updated_at": "2026-10-26T09:00:00+08:00",
  "description": "招募熟悉 Python 的队员共同完成竞赛项目。",
  "note": null,
  "announcement_id": 42,
  "closed_at": null,
  "full_at": null,
  "close_reason": null,
  "my_application": null,
  "permissions": {
    "can_apply": true,
    "can_edit": false,
    "can_close": false,
    "can_delete": false,
    "can_govern_delete": false,
    "can_view_applications": false,
    "apply_blocked_reason": null
  }
}
```

### 5.4 列表、详情及写操作

| 接口 | 输入与行为 | 成功 data |
| --- | --- | --- |
| GET /recruitments | `q`、`type`、`tag`、`status`、`announcement_id`、分页；默认展示所有未删除招募 | 分页 RecruitmentSummary |
| GET /me/recruitments | 同上，额外限定发布者为当前用户；包括关闭与满员，不包括删除 | 分页 RecruitmentSummary |
| GET /recruitments/{id} | 未删除的招募；不存在或已删除为 404 | RecruitmentDetail |
| POST /recruitments | 第 5.2 节请求；新建招募与标签同一事务提交 | 201，RecruitmentDetail |
| PATCH /recruitments/{id} | 仅发布者在 open 且未到截止时修改 | 200，RecruitmentDetail |
| POST /recruitments/{id}/close | 仅发布者在 open 且未到截止时关闭；空请求体或 `{}` | 200，RecruitmentDetail |
| DELETE /recruitments/{id} | **本人删除**：仅发布者身份，受进行中且未删除的状态窗口限制；即使发布者拥有管理员标记也不绕过限制；JSON `reason` 可选（1～500 字） | 200，null |
| DELETE /admin/recruitments/{id} | **治理删除**：当前管理员可处置任意未删除状态的招聘；JSON `reason` 必填 1～500 字；与本人删除使用不同操作入口 | 200，null |

`q` 对标题或描述做不区分大小写的包含搜索，去首尾空白，空串不筛选。`type/status` 为单一枚举，`tag` 为单个正整数标签 ID，多个条件取交集。无匹配标签正常返回空列表。公开列表和本人列表均按有效状态分为进行中、已满员、已关闭三组，依次展示。组内按 `created_at DESC, id DESC` 稳定排序。`type=activity` 包含历史实验室实习，兼容筛选 `type=internship` 仅匹配这些历史记录，返回的类型仍是 `activity`。类型、状态或标签参数空值/格式非法返回 400。

`GET /recruitments?announcement_id=42` 分页返回该公告下未删除的招聘，关闭和满员记录仍按现有排序展示。有效公告无匹配项时返回 200 和空分页。编号格式无效返回 400，公告不存在或已删除返回 404。

列表筛选、排序、详情的 `status` 使用同一时刻的有效状态：已满员优先，其余原 open 且到截止的表现为 closed。详情相应使用截止时间作为有效 `closed_at`，不把任务延迟当作仍可投递。写操作仍先调用既有补执行逻辑，再在锁内验证实际状态。

对象可见但非发布者编辑/关闭为 403；窗口不允许为 409 `RECRUITMENT_NOT_EDITABLE`。人数上限低于已接受人数为 409 `HEADCOUNT_BELOW_ACCEPTED`；等于时在同一事务进入 full 并拒绝其余处理中申请。重复删除已删除对象为 404，重复关闭已关闭对象为 409，不重复生成通知。

在权限与操作窗口有效的前提下，PATCH 的内容和标签集合与当前值相同时返回当前详情，不更新 `updated_at` 或生成通知；标签顺序变化、历史实习记录仅回传其展示类型 `activity` 均不视为内容变化。相同内容的并发请求在锁内只产生一次有效修改。

软删除在同一事务内将 `deleted_at` 置为删除时间，补执行后仍为 `processing/accepted` 的申请转为 `invalid`，并将 `accepted_count` 归零。已拒绝、已撤回状态不变，招聘原业务状态及 `closed_at/full_at` 保留；历史接受结果由状态变更记录追溯，不因人数归零重新开放，不提供恢复入口。

**通知接收范围：** 招募修改或删除只通知变更前仍为 processing/accepted 的申请人，已撤回或已拒绝者不再通知。调低人数上限触发满员时，相关申请人收到招募变更通知，剩余处理中申请另收到自动拒绝结果。治理删除另向发布者发送包含名称、处置结果和原因的通知；手动关闭向发布者发送明确的手动关闭通知，不立即拒绝已有申请。删除审计、通知及业务变更同事务提交，权限拒绝沿用公共审计处理。

## 6. 申请与私有简历接口

### 6.1 状态与数据结构

申请状态为 `processing`（处理中）、`accepted`（已接受）、`rejected`（已拒绝）、`withdrawn`（已撤回）、`invalid`（已失效）。暂留是发布者私有的 `publisher_mark=hold`，申请仍为 processing；未暂留为 `none`。

| 数据结构 | 字段 |
| --- | --- |
| RecruitmentReference | `id`、`title`、`type`、`status`、`is_deleted`、`deleted_at`（可空）。`type` 使用第 5.1 节的展示类型，申请历史可保留已删除招聘的摘要 |
| ApplicationSummary | `id`、`recruitment: RecruitmentReference`、`applicant: PublicUser`、`status`、`created_at`、`updated_at`、`decided_at`（可空）、`permissions`；发布者另按权限获得 `applicant.name`、`publisher_mark`、`has_unseen_update` |
| ApplicationDetail | Summary 全部字段，加按权限裁剪的 `note`（可空）、`resume: {name, size, type}`；size 为字节数，type 为 pdf/doc/docx |

列表不返回 `note` 或简历元数据。文件名来自服务端清洗结果，最多 255 个 UTF-8 字节；不返回存储路径或公开下载链接。`permissions` 含 `can_modify`、`can_withdraw`、`can_process`、`can_download_resume`；当前状态和身份不满足时为 false。这些值用于前端操作展示，写请求仍由服务端重新校验。

申请查询同样按服务端当前时刻解释状态：未删除招聘已满员或已到关闭后七天边界时，尚未补执行的 processing 投影为 rejected，`decided_at` 分别为 `full_at` 或七天边界，修改/撤回/处理权限均为 false；不能直接用尚未补执行的数据库值生成按钮。该有效状态用于列表筛选、详情及状态统计，持久化和通知仍由状态补执行负责。

| 关系与状态 | 申请记录 | 补充说明 | 简历元数据与文件 | 私有标记 / 未读修改 |
| --- | --- | --- | --- | --- |
| 申请人，processing/accepted/rejected | 可见 | 可见 | 可见 | 不返回 |
| 申请人，withdrawn/invalid 或招聘已删除 | 可见 | 可见 | 可见，可下载仍保留的文件 | 不返回 |
| 发布者，招聘未删除且申请为 processing/accepted | 可见，含申请人姓名 | 可见 | 可见 | 返回 |
| 发布者，申请人仍在册、招聘未删除且申请为 rejected | 可见，含申请人姓名 | 可见 | 不返回，预览与下载均禁用（下载 403） | 返回 |
| 发布者，申请人仍在册、申请为 withdrawn/invalid 或招聘已删除 | 可见，含申请人姓名 | 不返回 | 不返回，下载为 403 | 不返回 |
| 发布者，申请人已注销 | 可见，姓名及昵称均为“已注销用户”，uid、role 为 null | 不返回 | 不返回，下载为 403 | 不返回 |
| 无业务关系的用户或管理员 | 404 | 不返回 | 不返回 | 不返回 |

申请列表、详情、简历和相应联系入口共用第 9.1 节的留存边界。到期后列表移除该项，详情及下载返回 404。留存期内仍按上表裁剪字段和下载权限。

申请人从 `/me` 读取自己的姓名。管理员参与招聘时适用其申请人或发布者身份对应的权限。发布者只可下载未删除招聘下处理中或已接受申请的简历；仅关闭招聘不改变此权限。

详情 `data` 示例：发布者查看仍在处理窗口内的申请；`has_unseen_update=true` 表示已有修改标记，新提交的该标记默认为 false。

```json
{
  "id": 201,
  "recruitment": {
    "id": 101,
    "title": "软件工程竞赛组队",
    "type": "competition",
    "status": "open",
    "is_deleted": false,
    "deleted_at": null
  },
  "applicant": {"uid": "22222222222222222222222222222222", "nickname": "申请同学", "role": "student", "name": "陈同学"},
  "status": "processing",
  "created_at": "2026-10-26T09:30:00+08:00",
  "updated_at": "2026-10-26T10:00:00+08:00",
  "decided_at": null,
  "publisher_mark": "none",
  "has_unseen_update": true,
  "note": "熟悉 Django 和 PostgreSQL。",
  "resume": {"name": "简历.pdf", "size": 4096, "type": "pdf"},
  "permissions": {
    "can_modify": false,
    "can_withdraw": false,
    "can_process": true,
    "can_download_resume": true
  }
}
```

### 6.2 投递、列表、详情与下载

| 接口 | 输入 / 权限 | 成功 data |
| --- | --- | --- |
| POST /recruitments/{id}/applications | multipart；必填一个 `resume` 文件，可选 `note` 字符串；本人不能申请自己的招募，须已确认隐私告知 | 201，ApplicationDetail |
| GET /recruitments/{id}/applications | 仅发布者；`status` 为单一申请状态，另有分页参数；删除后在留存期内仍可查看受限历史记录 | 分页 ApplicationSummary |
| GET /me/applications | 当前申请人；可按 `status`、`recruitment_id` 筛选，另有分页参数；包括撤回的旧记录 | 分页 ApplicationSummary |
| GET /applications/{id} | 仅申请人或发布者，遵守第 6.1 节权限 | ApplicationDetail |
| GET /applications/{id}/resume | 同一对象权限校验后，再检查 can_download_resume | 200，文件流，非信封 |

申请列表按 `created_at DESC, id DESC` 排序。`status` 非法或 `recruitment_id` 非正整数为 400；不存在或不属于本人的筛选结果为空。发布者申请列表的招募不存在或访问者不是发布者为 404；不能凭管理员身份查询。

`note` 去首尾空白后最多 1000 字，省略或空串归一为 null，不从 multipart 文本 `"null"` 推断空值。上传不接受未知字段、重复字段或多个同名文件。简历只接受 PDF/DOC/DOCX，非空且不超过 10 MiB（10,485,760 字节），同时验证扩展名、实际大小及文件特征；客户端 MIME 不作为信任依据。缺失必填文件是 400 `VALIDATION_ERROR`，文件不合格是 400 `INVALID_RESUME_FILE`。

同一用户对同一招募最多存在一条未撤回申请，已接受或已拒绝后不能重投；撤回后可重新 POST，生成新 ID。本人投递、隐私未确认、窗口关闭、重复投递分别使用第 2.3 节错误码。已删除招募按 404 处理。

下载成功使用 `Content-Disposition: attachment` 和清洗后的文件名；Content-Type 分别为 `application/pdf`、`application/msword`、`application/vnd.openxmlformats-officedocument.wordprocessingml.document`。对象不可见返回 404；发布者对仍可见的已拒绝、已撤回、已失效或招聘已删除的申请下载返回 403；申请人本人可下载保留文件；文件实际缺失返回 404，不暴露物理路径。发布者读取他人简历写审计，文件流仍携带请求 ID；敏感详情和下载响应须使用 `Cache-Control: private, no-store`。

上传示例：

```javascript
const form = new FormData();
form.append('resume', selectedFile);
form.append('note', noteText ?? '');
const response = await fetch(`/api/v1/recruitments/${recruitmentId}/applications`, {
  method: 'POST', credentials: 'same-origin',
  headers: { 'X-CSRFToken': csrfToken },
  body: form,
});
// 不手写 Content-Type；由浏览器生成 multipart boundary。
```

### 6.3 修改、撤回与处理

`PATCH /applications/{id}` 使用 multipart，接受可选的 `note`、`resume`，至少提供一项。省略的字段不变，空字符串 note 清空说明，文件不能通过空值删除。仅申请人本人在申请仍为 processing、招聘未删除且仍处于开放或关闭后七天处理窗口内可修改。实质修改成功返回 200 和 ApplicationDetail，置未读修改标记并通知发布者。替换简历时事务回滚保留原文件，提交后删除旧文件，文件删除失败由清理任务重试。

实际发生的申请修改、撤回、接受、拒绝及暂留标记变化，均在业务事务中写入 `application_update` 审计记录；重复暂留/取消暂留和只读已阅确认不另记。有效窗口内仅重复提交相同说明且未上传新文件时，返回当前详情，不更新版本、未读修改标记、通知或审计。上传新文件仍作为一次申请更新处理。审计不保存申请说明或简历内容。

以下动作使用 POST，除 read 外请求体为空或 `{}`；成功均为 200、ApplicationDetail：

| action | 操作者 | 行为与边界 |
| --- | --- | --- |
| withdraw | 申请人 | 与修改条件一致；转 withdrawn，撤销发布者简历访问，本人仍可下载保留文件；再次投递走新建接口 |
| accept | 发布者 | 仅 processing 且在处理窗口、未满员时接受；增加 accepted_count，达到上限时进入 full 并拒绝剩余处理中申请 |
| reject | 发布者 | 仅 processing 且在处理窗口时拒绝；转 rejected，不增加人数 |
| hold | 发布者 | 仅 processing 且在处理窗口时标记 hold；不向申请人展示，不产生接受/拒绝通知 |
| unhold | 发布者 | 同上，标记恢复 none |
| read | 发布者 | 确认已查看的申请修改，见下文；不代表接受申请或读取通知 |

hold/unhold 在仍满足操作条件且标记已是目标值时返回当前记录，不重复产生业务副作用。其他终态操作不能重放：同一申请重复 accept/reject/withdraw 返回 409，不重复计数或通知。身份不符但对象可见为 403；对象不可见为 404。

状态操作先补执行招募到期及自动拒绝，再在招募锁、申请锁下校验。校验优先顺序为对象访问、操作者身份、申请是否 processing、招募处理窗口与人数；因此到期补执行已将申请拒绝后返回 `APPLICATION_NOT_PROCESSING`，不能要求前端只接受 `PROCESSING_WINDOW_CLOSED`。最后名额竞争最多一份申请成功。

**未读修改确认**：`GET /applications/{id}` 及列表不清除 `has_unseen_update`。发布者展示详情后显式调用 `POST /applications/{id}/read`，JSON 必填 `{"seen_updated_at":"2026-10-26T10:00:00+08:00"}`，使用刚读取详情的 `updated_at`。写服务在锁内比较时间点：版本一致才清除标记；期间出现新修改则保留标记，并返回当前详情供刷新。仅该确认不改变内容版本时间；重复确认无额外副作用。仍须遵守对象可见性及私有标记权限，withdrawn/invalid 或招聘已删除时不可确认。

### 6.4 状态变更追溯

状态变更持久化于 `application_status_history`，记录申请及招聘、前后状态、原因、操作者、业务生效时间与实际记录时间。覆盖接受、主动拒绝、撤回、满员或超时自动拒绝、发布者注销自动拒绝（`publisher_cancelled`）、招聘删除失效及申请人注销撤回或录取失效（`applicant_cancelled`）。暂留、已阅和说明修改不产生状态变更行。事件与业务同事务提交，重复动作不重复写入。

状态历史仅供受控审计。客户端通过申请详情读取当前结果。

## 7. 通知接口

Notification 对象为 `id`、`type`、`title`、`content`、`recruitment_id`（可空）、`application_id`（可空）、`announcement_id`（可空）、`target_is_deleted`、`is_read`、`created_at`。不返回接收人邮箱、私有文件信息、简历内容或申请人的完整身份；客户端跳转目标仍受目标接口的权限校验。

`target_is_deleted` 表示关联招聘或公告当前已软删除；无关联的旧通知为 false。它不表示申请状态或下载权限。通知正文保留事件发生时的语义，当前申请状态及操作权限从申请接口读取。例如，历史“申请已接受”通知仍保留，招聘后来被删除时该标记为 true，申请接口返回 invalid 及删除提示。

| 接口 | 输入与行为 | 成功 data |
| --- | --- | --- |
| GET /notifications | 仅当前用户；可选 `is_read=true/false`，另有分页参数；按 `created_at DESC, id DESC` | 分页 Notification |
| GET /notifications/unread-count | 当前用户当前可见的未读通知数 | `{"unread_count":0}` |
| POST /notifications/{id}/read | 空请求体或 `{}`，只能修改自己的通知；重复调用保持已读 | Notification |
| POST /notifications/read-all | 空请求体或 `{}`，只更新当前用户当前可见的未读通知 | `{"updated_count":0}`，返回本次实际更新条数 |

无权读取或修改他人的通知返回 404；`is_read` 空值、数字或其他字符串为 400。与申请关联的通知随申请到期退出列表、未读数及已读范围。独立的招聘或公告治理通知按原接收关系保留。读取和已读采用相同的接收人及目标关联权限：申请关联须匹配招聘且接收人为申请人或发布者；纯招聘通知限发布者；投稿获批通知限投稿人，公告删除通知限发布人和投稿人，同一人只收一条；无关联旧通知仍仅限其接收人。管理员无额外读取权。标记全部已读仅更新该次数据库语句可见的未读记录，之后到达的通知保持未读。

通知类型及接收规则如下，创建时由统一业务服务校验关联与接收人：

| type | 接收人及内容 | 关联 |
| --- | --- | --- |
| anonymous_acceptance_invalidated | 招聘发布者，提示原录取因申请人注销已失效且名额保留 | 仅招聘，打开该招聘的申请列表，到期随申请清理 |
| anonymous_withdrawal | 招聘发布者，提示一份处理中申请因账号注销撤回 | 仅招聘，无申请人引用，到期随申请清理 |
| application_submitted / application_updated / application_withdrawn | 招聘发布者；分别提示提交、修改或撤回 | 招聘及对应申请 |
| application_accepted / application_rejected | 申请人；拒绝明确区分发布者主动拒绝、满员和七天处理期届满 | 招聘及对应申请 |
| recruitment_updated | 修改前仍为 processing/accepted 的申请人；若随后自动拒绝，另发拒绝通知 | 招聘及对应申请 |
| recruitment_deleted | 本次转为 invalid 的申请人；说明招聘删除及申请失效 | 招聘及对应申请 |
| recruitment_closed / admin_removed | 招聘发布者；关闭区分手动/到期，治理删除包含处置原因 | 仅招聘 |
| announcement_admin_removed | 公告删除（治理入口）：发布人与投稿人各一条（相同只通知一次）；包含名称、处置结果和原因，撤销管理员身份后仍可读取本人通知 | 仅公告 |
| announcement_removed | 公告删除（本人删除入口）：发布人与投稿人去重通知；包含名称与处置结果，无原因 | 仅公告 |
| announcement_submission_approved | 投稿人；投稿已通过审核并发布 | 生成的公告 |
| announcement_submission_rejected | 投稿人；投稿已驳回，包含投稿名称与驳回理由 | 无目标关联 |

暂留/取消暂留、正常发布公告不生成状态或广播通知；公告删除按上表通知发布人与投稿人（两者相同只通知一次），不产生广播。事件通知与业务同事务提交；状态锁、重复动作校验及无变化修改判断保证不重复处理同一事件。迟到补执行仍生成必要通知，`created_at` 为实际创建时间，申请的 `decided_at` 保留业务生效时间。

读取申请或通知列表均不会自动标记通知已读；通知已读不会清除申请的 `has_unseen_update`，申请已阅确认也不会修改通知已读状态。

目标关联规则：`announcement_id` 非空时 `recruitment_id`、`application_id` 必须为空；`application_id` 非空时 `recruitment_id` 必须非空且与申请所属招聘一致。保留旧通知数据，不重写历史正文、不补造缺失事件；关联不符的记录不进入列表或已读范围。已删除目标的通知仍可见并通过 `target_is_deleted` 提示删除；目标接口继续按 404/权限校验，不恢复公开详情或发布者的简历访问权。

**邮件功能边界：** 业务事件只生成站内通知，不创建 `EmailLog(PENDING)` 或挂接派发回调；`email_notify_enabled` 为兼容字段，不控制发信，前端不应将其展示为可用邮件功能。`email_log` 表及历史数据保留。

## 8. 公告与投稿接口（FR-09）

公告模型与权限设计见 `backend/design_file/design_manuscript/announcement_plan.md`；字段与约束见 `backend/design_file/design_manuscript/database.md` 1.9。

### 8.1 公告对象与发布删除

Announcement 对象字段：`id`、`title`、`content`、`time_kind`（`deadline` 报名截止时间 / `event` 活动时间）、`event_at`、`link_url`（可空）、`is_pinned`（只读）、`created_at`、`updated_at`、`author`（PublicUser：`uid`、`nickname`、`role`）与 `permissions`。不返回 `real_id`、邮箱、投稿人等内部信息。

`permissions` 区分两种删除入口：`can_edit` 恒为 `false`（公告不可编辑）、`can_delete`（当前管理员且为作者，本人删除入口）、`can_govern_delete`（当前管理员，治理删除入口）。写请求仍由服务端重新鉴权。

字段约束（去首尾空白后计数）：

| 字段 | 必填 | 约束 |
| --- | --- | --- |
| title | 必填 | 1～100 字 |
| content | 必填 | 纯文本（不解释为 HTML），1～5000 字 |
| time_kind | 必填 | `deadline` 或 `event` |
| event_at | 必填 | 带时区 ISO 8601；不限制必须晚于当前时间；已过时间不自动等于已删除 |
| link_url | 可选，可显式 null | 最多 500 字，仅 `http://`、`https://` 绝对地址 |
| recruitment_id | 旧客户端兼容 | 可省略或传 null。非空值返回 400，关联由发布招聘时的 announcement_id 建立。 |

`is_pinned` 为数据库保留字段，HTTP 不提供置顶能力：不可写、不参与排序与筛选。未知字段、`is_pinned` 写入、只读字段提交均返回 400。

| 接口 | 权限 | 输入与行为 | 成功 data |
| --- | --- | --- | --- |
| GET /announcements | 已登录 | 仅未删除；按 `created_at DESC, id DESC` 稳定分页（直接发布与审核通过按实际发布时间倒序） | 分页 Announcement |
| GET /announcements/{id} | 已登录 | 不存在或已删除为 404 | Announcement |
| POST /announcements | 当前 `is_admin` | 管理员直接发布；字段校验如上 | 201，Announcement |
| PATCH /announcements/{id} | —— | 已登录用户请求编辑返回 405，Django 公告后台只读 | —— |
| DELETE /announcements/{id} | 当前 `is_admin` 且为作者 | **本人删除**：软删除，不需要原因；删除结果通知发布人与投稿人（`announcement_removed`） | 200，null |
| DELETE /admin/announcements/{id} | 当前 `is_admin` | **治理删除**：JSON `reason` 必填 1～500 字；同一事务完成软删除、审计与删除结果通知（`announcement_admin_removed`，含原因） | 200，null |

### 8.2 投稿与审核

普通用户提交 `title`、`content`、`time_kind`、`event_at` 和可选的 `link_url`，校验规则同 8.1。提交后不能编辑或撤回。被驳回后可重新填写提交，按新投稿计数。

| 响应对象 | 字段 |
| --- | --- |
| 投稿（Submission） | `id`、`title`、`content`、`time_kind`、`event_at`、`link_url`、`status`、`submitted_at`、`reviewed_at`、`reject_reason`、`announcement_id`。状态为 `pending`、`approved` 或 `rejected`，链接、审核时间、驳回理由和生成的公告 ID 均可为空 |
| 待审池条目 | `id`、`title`、`content`、`time_kind`、`event_at`、`link_url`、`submitted_at`、`submitter`、`claimed_by`、`claimed_until`、`overdue`。投稿人与领取人使用 PublicUser，领取人及截止时间可为空。截止时间与当前时间相等时领取已到期 |
| 领取成功 | Submission 的全部字段，另有 `claim_id`（UUID 字符串）和 `claimed_until`（带时区的截止时间）。客户端保存本次领取返回的两个值 |

| 接口 | 权限与输入 | 成功 data |
| --- | --- | --- |
| POST /announcement-submissions | 普通用户。上海自然日最多提交 5 条，同时待审最多 5 条，均含本次。当前管理员走 `POST /announcements` 直接发布，在此投稿返回 403 | 201，Submission |
| GET /me/announcement-submissions | 登录用户查询本人全部投稿，按提交时间、编号倒序。权限变化后仍可查本人历史投稿 | 分页 Submission |
| GET /admin/announcement-submissions | 当前管理员共享待审池。仅列待审稿，`total` 为待审总数。超过 24 小时者优先，组内按提交时间、编号升序 | 分页待审池条目 |
| POST /admin/announcement-submissions/{id}/claim | 当前管理员提交 `{}` 领取 15 分钟。同一人在有效期内重试返回原批次和原截止时间 | 200，领取成功对象 |
| POST /admin/announcement-submissions/{id}/release | 当前领取人提交 `{"claim_id":"…"}`，交回本次领取 | 200，Submission |
| POST /admin/announcement-submissions/{id}/approve | 当前领取人提交 `{"claim_id":"…"}`，按投稿原文发布，公开署名为审核管理员 | 200，Submission，含生成的 `announcement_id` |
| POST /admin/announcement-submissions/{id}/reject | 当前领取人提交 `{"claim_id":"…","reason":"驳回理由"}`，理由须为 1～500 字 | 200，null |

交回或到期后重新领取会得到新批次，即使两次领取人相同。操作时须原样传回当前 `claim_id`。缺少或传入无效格式返回 400；在待审稿上使用过期、已交回、他人或旧批次返回 409 `SUBMISSION_LOCKED`。已处理投稿收到格式正确的重复审核请求返回 409 `SUBMISSION_ALREADY_PROCESSED`。普通用户访问待审池或审核操作返回 403。

通过或驳回时，审核结果、审计及投稿人的站内通知同事务提交。通过通知关联新公告，驳回通知包含投稿名称和理由。已发布公告按实际发布时间进入列表，对外仅显示发布管理员。

### 8.3 通用行为与错误口径

- 未登录 401；本人删除时不是作者、普通用户直接发布公告或执行治理及审核操作返回 403；对象不存在或已删除 404（含重复删除：不重复写审计与通知）；不支持的方法（如对 `/announcements` 的 PATCH/DELETE、对 `/announcement-submissions` 的 PATCH）405 `METHOD_NOT_ALLOWED`。
- 写操作在行锁内重新读取对象并复核状态与权限；删除并发仅一次业务结果，后到请求按 404 处理，对象不会复活。
- 管理员权限按请求实时读取；作者被撤销管理员权限后，发布、删除与治理删除全部拒绝（含其旧会话）。
- 每次发布与删除在同一事务内写入审计（`target_type=announcement`）；治理删除的 `reason` 写入审计的 `reason`。**所有公告删除（本人删除与治理删除）均通知发布人与投稿人，两者相同只通知一次**；正常发布不产生站内通知或邮件。
- 公告详情使用 `GET /recruitments?announcement_id={id}` 展示相关招聘列表。兼容期内公告响应的 `recruitment_id` 固定为 null，`recruitment_available` 固定为 false。公告删除后招聘仍可独立查看。

## 9. 状态与一致性规则

### 9.1 时间与删除边界

- `now >= deadline` 停止新投递；未满员的关闭招募仅在 `now < closed_at + 7 天` 时允许处理已有申请及申请人修改/撤回，到七天边界自动拒绝剩余 processing。
- 满员优先于关闭；处理中的申请被自动拒绝后不能修改或撤回。暂留不延长处理窗口。
- 删除将 processing/accepted 转 invalid；已接受申请的 `decided_at` 保留首次决定时间，招聘删除导致的失效时间取 `deleted_at`。已接受申请因申请人注销失效时，取 `applicant_cancelled` 历史事件的业务时间。
- **申请留存**以首次关闭、满员、软删除中最早的非空时刻为起点。自然截止尚未补执行时按截止时间计算。满 180 天的当刻，申请列表、详情、简历、关联通知和首次联系来源即失效。清理任务将各状态数量写入招聘，再清除申请、状态历史、关联通知及相关历史邮件。文件删除失败保留重试任务，清理重跑不重复计数。独立审计至少保留一年，解除所清理申请与审计操作者的身份关联。
- 读取不得清除未读标记。时间到期的展示状态、权限与筛选应一致；数据库状态补执行和通知由既有状态工具在写操作或同步命令中完成。

### 9.2 事务与资源一致性

新建招募与标签关联原子保存。已有招募及申请的写操作先独立提交必要的到期状态补执行，再按招募锁、申请锁的顺序执行业务事务。业务校验失败不撤销已提交的到期状态；状态、人数、结构化状态历史及产生的通知和审计随业务事务提交或回滚。等待锁期间跨过时间边界时，先独立完成补执行，再按取得锁后的时间执行业务。

申请提交先检查身份与隐私确认，再校验并暂存文件；业务失败清理新文件，简历替换提交成功后才尝试清理旧文件。业务事件仅创建站内通知，不排队邮件任务。

申请列表在分页前过滤归属及有效状态，与详情共用有效状态和留存时间边界；通知查询及已读采用一致的关联权限。简历下载在短事务内复核权限、打开文件并记录发布者查看审计，文件传输在事务外进行。GET 请求不代替状态同步或显式已读操作。

## 10. 对方主页与站内聊天

对方主页和聊天均要求登录。主页只展示公开资料，聊天仅会话双方可读写。管理员参与自己的会话时与普通用户遵循相同规则。聊天未读数与第 7 章的业务通知未读数分别计算。

### 10.1 首次联系与复用会话

| 从哪里进入 | 对方编号 | 来源字段 |
| --- | --- | --- |
| 公开招聘详情 | `publisher.uid` | `recruitment_id` 为该条未删除招聘的编号，进行中、满员及关闭均可 |
| 本人发布招聘的申请列表 | `applicant.uid` | `application_id` 为本人收到的该份申请编号。仍可见的申请历史可作为来源，简历下载权限单独判断 |
| 已有会话 | `peer.uid` | 可省略来源，原招聘后续删除也可继续会话 |

1. 先请求 `GET /users/{uid}`。首次联系附表中一个来源查询参数。成功返回 `uid`、`nickname`、`role` 和 `chat={"can_chat":true,"conversation_id":null}`。已有会话时返回其数字编号。打开主页不会创建会话。
2. 用户点击联系时，请求 `POST /chat/conversations`，JSON 传相同的 `peer_uid` 和来源字段。新建返回 201，复用返回 200，二者均返回 Conversation。并发或相向发起也使用同一编号。
3. 首次联系未提供合法来源、目标不存在或账号停用返回 404。联系本人或同时传两种来源返回 400。系统不提供用户搜索入口。停用账号的原会话仍可由另一方查看保留期内的历史消息，发送新消息返回 404。

例如，从招聘 18 的详情进入发布者主页时，请求 `GET /users/11111111111111111111111111111111?recruitment_id=18`。点击联系后的请求体如下。

```json
{"peer_uid":"11111111111111111111111111111111","recruitment_id":18}
```

### 10.2 会话、消息与回执

| 接口 | 请求与行为 | 成功 data |
| --- | --- | --- |
| GET /chat/conversations | 本人会话分页。按最近可见消息时间倒序。空会话在后，同组再按会话创建时间及编号倒序 | 分页 Conversation |
| GET /chat/conversations/unread-count | 合计本人所有会话中未读的对方消息 | `{"unread_count":2}` |
| GET /chat/conversations/{id}/messages | 历史分页，按发送时间和消息编号倒序。可选 `before_id` 定位该会话中指定可见消息之前的记录 | 分页 Message |
| POST /chat/conversations/{id}/messages | JSON 仅含 `content`。发送者取当前会话身份，接收者为另一方 | 201，Message |
| POST /chat/conversations/{id}/read | 提交页面实际展示的对方消息编号，如 `{"message_ids":[31,32]}`。一次 1～50 个不同的正整数 | `{"updated_count":2}`，重复回执返回 0 |

Conversation 返回 `id`、`peer`（公开编号、昵称、身份）、`last_message`（Message 或 null）、`unread_count` 和 `updated_at`（最近可见消息时间，空会话取创建时间）。以下为一条 Message 响应。

```json
{
  "id": 32,
  "conversation_id": 7,
  "sender_uid": "11111111111111111111111111111111",
  "recipient_uid": "22222222222222222222222222222222",
  "content": "周五下午见 👋",
  "created_at": "2026-11-23T16:00:00+08:00",
  "read_at": null
}
```

- 消息为非空纯文本，可含换行和 Emoji，上限 500 个 Unicode 码点。仅空白、HTML 标签、无效控制字符或超长正文返回 400，上传附件返回 415。前端按纯文本显示，Markdown 标记也按字面展示。JavaScript 可用 `Array.from(text).length` 计算码点数。
- 同一发送者在所有会话中合计每滚动 60 秒最多成功发送 50 条。第 51 条返回 429 `RATE_LIMITED`，同时暂停发送 60 秒。`data.details.retry_after` 为向上取整的剩余秒数。暂停期间重试不延长截止时间。
- 会话列表、消息列表和未读数查询均不标记已读。回执只改变指定的对方消息，漏传或新到的消息仍未读。回执含本人消息、其他会话编号或已到期消息时整批返回 404，已有状态保留。第三人访问会话消息或回执同样返回 404。
- 消息按上海本地发送时刻保留六个自然月，目标月份无对应日期时取月末同一时刻。到期即从历史、最近消息和未读数排除。清理命令物理删除到期消息，保留会话，双方仍可续聊。

### 10.3 前端调用顺序

从主页获取或复用会话后，打开消息列表并按时间正序渲染当前页。回翻时将当前最早一条消息的 `id` 作为 `before_id`，从过滤后的第 1 页读取，避免新消息到达改变历史页边界。若起点已过期返回 404，重新读取当前列表。

发送成功后，用响应中的消息编号合并页面数据。回到会话、定时刷新或收到发送响应时，可重新读取最近消息、会话摘要及未读总数，并按编号去重。对方消息实际显示后再提交回执。所有写请求须携带会话 Cookie 和当前 CSRF 令牌，见第 3.2 节。

会话和消息编号为 JSON 整数。每页最多 50 条，使用消息编号提交已读回执。
