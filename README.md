# 济遇 · 校内竞赛与活动招聘平台

面向同济大学师生的竞赛组队、校内活动招聘与公告平台。
仓库包含 React 前端与 Django 后端。页面已全部接入 Sprint 3 后端：同济邮箱验证码注册、密码/验证码登录、公告投稿与审核工作台、招聘与公告双向关联、对方主页与站内聊天、账号注销。[前端交接说明](Project_Progress_Record/Sprint3_BackEnd/Record/frontend_handoff.md)｜[12.1 测试反馈修复记录](Project_Progress_Record/Sprint3_FrontEnd_BugFix/Record/frontend_bugfix_record_1201.md)

## 1. 当前状态

| 功能域 | 数据来源 | 说明 |
| --- | --- | --- |
| 注册 / 登录 / 会话 | 后端 `/auth/register/send-code`、`/auth/register/verify-code`、`/auth/register` 及登录、会话接口 | 三步注册（邮箱 → 验证码 → 设置密码）；已注册邮箱只在验码成功后提示；支持密码或验证码登录，使用 CSRF 和 Session Cookie |
| 个人资料 | 后端 `GET/PATCH/DELETE /me`、`POST /me/privacy-consent` | 支持昵称修改与隐私确认；账号注销位于右上账号菜单（影响说明 + 二次确认）；注销后申请记录匿名保留，处理中→已撤回、已接受→已失效，名额与满员状态不变；账号菜单与各提示文案可查看完整的《个人信息处理告知》 |
| 用户头像 | 后端 `POST/DELETE /me/avatar`、`GET /avatars/{uid}` | 个人中心上传/替换/删除头像（JPG/PNG/WebP ≤2 MiB）；页头、招聘发布者、对方主页、聊天与申请列表展示；未设置或读取失败时显示昵称首字 |
| 公告（首页） | 后端 `/announcements`、`/announcement-submissions`、`/recruitments?announcement_id=` | 首页即公告页，按发布时间倒序分页；普通用户先看投稿规则再投稿，管理员直接发布或领取审核；公告发布后不可编辑；公告详情列出关联招聘 |
| 招聘 | 后端 `/recruitments`、`/me/recruitments`、`/tags` | 类型/标签/状态/关键词筛选，分页；支持发布者补充说明；发布时可选一条已发布公告建立关联，编辑时保留原关联 |
| 申请与简历 | 后端 `/me/applications`、`/recruitments/{id}/applications`、`/applications/{id}` 等 | 上传 PDF/DOC/DOCX（≤10 MiB）、修改、撤回、确认/暂留/拒绝、下载；已注销申请人的条目显示为「已注销用户」 |
| 站内通知 | 后端 `/notifications` | 页头小喇叭 + 右侧通知面板；首屏最多 100 条、可继续加载，覆盖投稿审核、公告删除、招聘与申请及注销事件 |
| 管理员内容管理 | 后端 `DELETE /admin/recruitments/{id}`、`DELETE /admin/announcements/{id}` | 独立入口、原因必填、通知发布者并写审计；另有公告审核工作台（待审红点） |
| 站内聊天 | 后端 `/chat/conversations`、`/users/{uid}` | 一对一纯文本；招聘详情与申请列表进入对方主页发消息；页头「消息」显示未读红点，支持分页回翻与已读回执 |

接口契约以 [`backend/design_file/api.md`](backend/design_file/api.md) 为唯一正文。

## 2. 页面与导航

首页展示竞赛与活动公告，可切换到招聘、个人中心和消息。页头「消息」按聊天未读数显示红点（与通知小喇叭分别计数），通知面板展示申请结果、投稿审核、招聘变化和管理员删除消息，支持单条或全部已读，并可持续加载历史通知。管理员在首页与账号菜单均可进入带待审红点的公告审核工作台。账号菜单「个人中心」下方提供《个人信息处理告知》入口，个人中心提醒、申请弹窗与注册页中的告知名称也可直接点击阅读。

## 3. 技术栈

React 18 · TypeScript 5 · Vite 5 · Tailwind CSS 3 · React Router 6 · Zustand 5 · lucide-react

## 4. 快速开始

### 4.1 启动后端

开发环境使用 PostgreSQL 并按 `backend/.env.example` 设置进程环境变量。Django 不自动加载 `.env`。从仓库根目录执行：

```bash
cd backend
python -m pip install -r requirements/base.txt
python manage.py migrate       # 拉取 Sprint 3 代码后需执行一次（注册验证码、聊天、注销等表）
python manage.py seed_tags
python manage.py runserver 127.0.0.1:8000
```

**启动方式与之前相同**：已有的管理员 PowerShell 启动 PostgreSQL、后端 `runserver` 与前端 `npm run dev` 三套命令都不变；仅在拉取本次后端 Sprint 3 合并后，首次启动前补一次 `python manage.py migrate`。若 SMTP 环境变量尚未配置，注册发码会返回 503「邮件发送服务暂时不可用」，已有账号仍可凭密码登录。

生产镜像、HTTPS 代理、迁移、定时任务及备份恢复见[后端运行手册](backend/deploy/README.md)。

### 4.2 启动前端

```bash
npm install
npm run dev        # http://localhost:5173
npm run typecheck  # tsc --noEmit
npm run build      # 生产构建（tsc + vite build）
npm run preview    # 预览构建产物
```

前端统一请求相对路径 `/api/v1/...`，由 Vite 代理转发到 `DEV_API_TARGET`（默认 `http://127.0.0.1:8000`，见 `.env`）。
代理保留 Host、Origin 与 Cookie，因此 CSRF 与同源会话可直接工作。

### 4.3 注册与登录

- 注册页按三步进行：填写同济邮箱并获取验证码 → 输入 6 位验证码 → 设置密码与身份资料。接口顺序见 [API 正文 4.3](backend/design_file/api.md#43-邮箱验证码注册)。
- 提示优先级：邮箱格式错误只提示邮箱；缺少验证码只提示验证码；**只有验证码校验成功后**，服务端才会告知该邮箱已注册，页面随后提供「去登录该邮箱」入口，不会在建号前泄露注册状态。
- 验证码 5 分钟有效，同一邮箱 60 秒内只能请求一次；注册与登录验证码共享该重发间隔。发码失败或额度超限时页面会展示具体原因。
- 已有账号可在 `/login` 使用密码或邮箱验证码登录；退出后原会话失效。忘记密码暂不提供在线重置，需由管理员处理。
- 后端通过阿里云邮件推送（DirectMail）向同济邮箱投递注册和登录验证码。实际发信账号、SMTP 专用密码和至少 32 字符的独立随机 HMAC 密钥仅在后端运行环境填写。[环境模板](backend/.env.example) · [部署说明](backend/deploy/README.md#1-配置与启动)
- 登录页不再提供开发调试登录入口；开发联调使用正式注册或已有账号密码登录，`POST /auth/dev-login` 仅保留为后端隔离测试能力。
- 管理员可直接发布公告，普通用户通过投稿交由管理员审核。部署人员可按邮箱授予或撤销业务管理员权限：

```bash
cd backend
python manage.py grant_admin --email 2151234@tongji.edu.cn
# 撤销：python manage.py revoke_admin --email 2151234@tongji.edu.cn
```

管理员可在「个人中心 → 管理员功能」、首页「公告审核工作台」或账号菜单进入公告审核与内容管理。

### 4.4 本地自检

```bash
npm run typecheck                 # 前端类型检查（strict + noUnusedLocals）
npm run build                     # 生产构建
cd backend && python manage.py check   # Django 系统检查
```

### 4.5 远程开发（服务与数据库都在服务器）

除本地模式外，本项目还支持“服务器跑服务、本地浏览器经 SSH 隧道访问”的开发方式：代码、Django、Vite、PostgreSQL 全部在同一台 Linux 主机，本地只开一条 `ssh -L 5173:127.0.0.1:5173` 隧道。这种方式不依赖本机的 Node/Python/PostgreSQL，数据库改动直接落在服务器上；隧道走页面同端口，HMR 也一并覆盖。

```powershell
.\scripts\dev.cmd                 # 一条命令：检查服务器 → 必要时拉起 → 建隧道 → 打开 http://127.0.0.1:5173
.\scripts\sync.cmd                # 本地 commit 之后，把代码同步到服务器副本
.\scripts\tunnel.cmd              # 只想建隧道（服务已确认在跑）时用
```

`.cmd` 只是薄包装，真正的逻辑在同名 `.ps1` 里：它们用 `-ExecutionPolicy Bypass` 调起 PowerShell，因此即使脚本没签名、或文件带“来自 Internet”标记也能直接跑。如果本机 PowerShell 执行策略允许，`.\scripts\dev.ps1` 同样可用。

| 脚本 | 作用 |
| --- | --- |
| `scripts/dev.cmd` / `dev.ps1` | 日常入口。检查服务器端口与健康检查，缺进程就整套拉起，然后建隧道并打开浏览器；`-Port 5174` 换本地端口 |
| `scripts/sync.cmd` / `sync-to-server.ps1` | `git bundle` → scp → 服务器 `fetch` + 硬重置；检测到待执行迁移会自动 `migrate`；前端由 Vite 热更新，后端由 `runserver` 自动 reload |
| `scripts/tunnel.cmd` / `tunnel.ps1` | 只建隧道，前台运行，`Ctrl+C` 断开（服务器服务不受影响） |
| `scripts/remote/dev_up.sh` / `dev_down.sh` / `dev_status.sh` | 服务器侧整套启停与自检（tmux 会话 `jimeet`，窗口 `api` / `web` / `shell`） |
| `scripts/remote/set_smtp.sh` | 交互式写入发信账号（输入不回显），写完自动重启并跑 `check_registration_mail` |

> 上面的命令是**本地 Windows 客户端**使用的；服务器侧命令（`scripts/remote/*.sh`）一律用 `bash`，两者不要混用。
> 直接运行 `.ps1` 报「未进行数字签名 / 在此系统上禁止运行脚本」时，不用改系统策略，改用 `.cmd` 即可；或一次性执行 `Get-ChildItem scripts -Recurse -Filter *.ps1 | Unblock-File` 去掉网络来源标记。

注意两点：**服务器运行的是它自己的仓库副本**，本地改完必须 commit 并同步才会生效；**tmux 进程扛得住断 SSH，扛不住服务器重启**，重启后用 `.\scripts\dev.cmd` 拉起即可。

验证码发信凭据只存在服务器的 `backend/.env`（`.gitignore`、0600），不写前端、不进仓库、不经他人转交。完整说明（架构图、端口、账号、两种改代码方式、排错表、安全边界）见[远程开发手册](docs/remote-dev.md)，本次环境搭建与验证过程见[远程开发环境记录](Project_Progress_Record/DevEnv/Record/remote_dev_environment.md)。

## 5. 目录结构

```
.
├─ src/                        前端源码（React + TS + Vite）
├─ public/                     静态资源（logo.png / images/ 背景图）
├─ backend/                    Django 后端、部署配置与接口文档
├─ docs/                       开发说明文档（远程开发手册）
├─ scripts/                    远程开发脚本（隧道 / 同步 / 服务器启停）
├─ Project_Progress_Record/    各迭代的正式计划与交付记录（索引见其 README）
├─ file/                       开发环境配置与需求整理资料
├─ dist/                       前端构建产物（gitignore）
└─ .env                        Vite 代理目标（DEV_API_TARGET）
```

前端 `src/` 内部结构：

```
src/
├─ pages/                     路由页面（1:1）
│  ├─ HomePage.tsx            首页：公告列表 / 发布公告 / 审核工作台入口
│  ├─ AnnouncementDetailPage.tsx
│  ├─ AnnouncementFormPage.tsx 管理员发布公告 / 普通用户投稿
│  ├─ AnnouncementJobsPage.tsx 公告下的相关招聘列表
│  ├─ JobsPage.tsx            招聘列表与筛选
│  ├─ JobDetailPage.tsx       招聘详情 / 申请入口 / 发消息 / 管理员操作
│  ├─ JobFormPage.tsx         发布与编辑招聘（含补充说明、发布时关联公告）
│  ├─ JobApplicationsPage.tsx 发布者申请管理 / 联系申请人
│  ├─ PeerProfilePage.tsx     对方主页（公开资料与聊天入口）
│  ├─ ProfilePage.tsx         个人中心（我发布的 / 收到的 / 我提交的 / 我的投稿）
│  ├─ PrivacyPage.tsx         个人信息处理告知独立页面
│  ├─ AdminPage.tsx           内容管理（招聘 / 公告 / 公告审核）
│  ├─ ChatPage.tsx            站内消息（后端会话、回翻与已读回执）
│  ├─ LoginPage.tsx           登录（密码/验证码）与三步注册
│  └─ ErrorPages.tsx          403 / 404
├─ components/
│  ├─ layout/                 AppHeader、Logo、NotificationBell（小喇叭）
│  ├─ ui/                     Button、Field、Modal、ConfirmDialog、StatusBadge、Pagination、Feedback、ToastHost
│  ├─ job/                    JobCard、JobTypeTag、QuotaProgress
│  ├─ announcement/           PublishAnnouncementButton（投稿规则弹窗）
│  ├─ account/                CancelAccountDialog（注销确认）、PrivacyNotice（个人信息处理告知弹窗与入口）、Avatar / AvatarDialog（头像展示与设置）
│  ├─ application/            ApplyDialog、EditApplicationDialog、FileUploader、ResumePreview
│  └─ guards.tsx              路由守卫（RequireAuth / RequireAdmin）
├─ content/                   静态长文本（privacyNotice.ts：个人信息处理告知唯一正文）
├─ features/                  useAuth、useJobs、useNotifications、useChatUnread、useSubmissionReview、useAsync
├─ domain/                    纯函数领域层
│  ├─ models.ts               领域模型（对齐后端契约）
│  ├─ labels.ts               枚举 → 中文文案唯一真源
│  ├─ format.ts               时间与剩余时长格式化
│  ├─ jobStatus.ts            招聘状态机 / 可否申请
│  ├─ permissions.ts          权限判定兜底
│  └─ validation.ts           表单 / 文件 / 账号校验
├─ data/
│  ├─ ports.ts                Repository 端口（UI 只依赖这些接口）
│  ├─ index.ts                依赖注入唯一开关（全部走后端 HTTP）
│  ├─ fetchAll.ts             按后端每页上限循环拉取
│  └─ http/                   API 客户端、DTO 映射、主仓储与聊天仓储（chat.ts）
└─ stores/                    Zustand（session / toast）
```

## 6. 与后端对接的关键约定

- 统一信封 `{ code, message, data, request_id }`；分页 `{ items, page, page_size, total }`，`page_size` 上限 50。
- `sessionid` 为 HttpOnly Cookie，`fetch` 使用 `credentials: 'same-origin'`；写请求带 `X-CSRFToken`。
- 登录/注册成功后重新 `GET /auth/csrf` 刷新令牌（后端会轮换 CSRF 密钥）。
- 权限以详情接口返回的 `permissions` 为准（`can_apply`、`can_edit`、`can_delete`、`can_govern_delete` 等）；前端只做展示，写请求仍由服务端校验。
- 招聘删除分两个入口：`DELETE /recruitments/{id}`（本人）与 `DELETE /admin/recruitments/{id}`（管理员，原因必填）。
- 招聘与公告的关联由招聘一侧建立：`POST /recruitments` 可选 `announcement_id`；`PATCH` 不接受该字段；公告详情用 `GET /recruitments?announcement_id=` 查询相关招聘。
- 申请详情读取**不清除** `has_unseen_update`；展示后调用 `POST /applications/{id}/read` 并传 `seen_updated_at` 确认已阅。
- 注册必须在同一会话内按「发码 → 验码 → 建号」顺序调用；验码成功前不提示邮箱是否已注册。
- 聊天历史按 `before_id` 回翻，已读回执只提交页面实际展示的对方消息；未读数与站内通知分别统计，页头分别显示红点。
- 通知已读与申请已阅相互独立；`target_is_deleted` 只表示关联对象已删除，不代表申请状态。通知面板按 50 条/页加载，可持续加载。
- 已注销用户的 `uid`、`role` 为 null：统一显示「已注销用户」，隐藏主页、联系与简历入口；匿名申请仍按原状态或撤回/失效状态保留。

## 7. 已知边界

| 项 | 说明 |
| --- | --- |
| 注册发码 503 | 未配置 SMTP 或投递失败时返回「邮件发送服务暂时不可用」。按 `backend/.env.example` 配置 `JIMEET_SMTP_*` 与 `JIMEET_REGISTRATION_HMAC_KEY` 后重启后端；已有账号不受影响 |
| 验证码重发 | 注册与登录验证码共享同一邮箱 60 秒冷却和发送额度；页面倒计时仅覆盖当前流程，服务端仍以额度为准 |
| 公告编辑 | 后端对公告 PATCH 返回 405，前端已移除编辑入口；已发布公告需删除后重新发布 |
| 招聘关联公告 | 关联只能在发布招聘时选择，编辑时保留原关联、不可修改；公告删除后招聘仍可独立查看，关联入口消失 |
| 已注销用户 | 申请记录在留存期内保留；发布者看到「已注销用户」，无法查看原身份、说明与简历，已占名额与满员状态不变 |
| 用户头像 | 后端已提供头像上传/删除与鉴权读取；当前支持 JPG/PNG/WebP、≤2 MiB。未上传时显示昵称首字；头像仅登录用户可读 |
| 头像注销清理 | 当前后端注销流程未显式清理 `avatar_file` 等字段与文件；前端注销后头像随 `uid` 置空不再展示。建议后端在注销事务中补齐清理，详见 12.9 记录 |
| 个人信息处理告知 | 当前文本依据 SRS 3.1 的收集、可见范围、180 天申请留存、6 个月聊天留存、注销与审计规则整理，属于产品初稿；如学校发布正式模板，替换 `src/content/privacyNotice.ts` 即可，无需改页面 |
| 通知历史 | 面板首屏最多 100 条，可继续加载；未读数以 `/notifications/unread-count` 为准，不受面板已加载条数限制 |
| 邮件通知 | 业务通知使用站内渠道。`email_notify_enabled` 为兼容字段，不控制注册验证码 |
| 学校 SSO | 两个 SSO 入口返回 501；正式注册通过同济邮箱验证码验证归属 |
| 公告关键词搜索 | 后端 `/announcements` 未提供 `q` 参数，前端只做分页 |
| 聊天留存 | 消息按服务端六个月规则清理；前端不缓存历史，刷新后以接口为准 |
| 远程开发进程 | 服务器服务跑在 tmux 里，断 SSH、关本地电脑都不影响；服务器重启或进程崩溃后需用 `scripts/dev.cmd`（或 `scripts/remote/dev_up.sh`）重新拉起 |
| 远程代码同步 | 服务器跑自己的仓库副本，本地提交后须执行 `scripts/sync.cmd` 才生效；未提交的改动不会被同步 |
| 远程开发发信 | 验证码邮件依赖服务器 `backend/.env` 中的 DirectMail 凭据（仅账号持有人本人填写）；未配置时注册发码返回 503，已有账号密码登录不受影响 |

## 8. 交付记录

- 远程开发环境搭建与验证记录：[`Project_Progress_Record/DevEnv/Record/remote_dev_environment.md`](Project_Progress_Record/DevEnv/Record/remote_dev_environment.md)
- 远程开发使用手册：[`docs/remote-dev.md`](docs/remote-dev.md)
- Sprint 2 前端适配与验收记录：[`Project_Progress_Record/Sprint2_FrontEnd/Record/frontend_sprint2_delivery.md`](Project_Progress_Record/Sprint2_FrontEnd/Record/frontend_sprint2_delivery.md)
- Sprint 3 前端适配与交付记录：[`Project_Progress_Record/Sprint3_FrontEnd/Record/frontend_sprint3_delivery.md`](Project_Progress_Record/Sprint3_FrontEnd/Record/frontend_sprint3_delivery.md)
- 12.1 测试反馈前端修复记录：[`Project_Progress_Record/Sprint3_FrontEnd_BugFix/Record/frontend_bugfix_record_1201.md`](Project_Progress_Record/Sprint3_FrontEnd_BugFix/Record/frontend_bugfix_record_1201.md)
- 12.7 UI 微调记录：[`Project_Progress_Record/Sprint3_FrontEnd_BugFix/Record/frontend_ui_tweak_1207.md`](Project_Progress_Record/Sprint3_FrontEnd_BugFix/Record/frontend_ui_tweak_1207.md)
- 12.9 头像上传适配记录：[`Project_Progress_Record/Sprint3_FrontEnd_BugFix/Record/frontend_avatar_upload_record_1209.md`](Project_Progress_Record/Sprint3_FrontEnd_BugFix/Record/frontend_avatar_upload_record_1209.md)
- 后端头像接口需求与交付：[`Project_Progress_Record/Sprint3_User_Avatar_Upload/`](Project_Progress_Record/Sprint3_User_Avatar_Upload/)
- 前端文案规范：[`docs/ui-copy-guide.md`](docs/ui-copy-guide.md)
- 后端交付说明：[Sprint 3 最终交付](Project_Progress_Record/Sprint3_BackEnd/Record/stage_06_delivery.md)
- 需求文档：[软件需求规格说明 3.1](file/tasks/软件需求规格说明3.1.md)
