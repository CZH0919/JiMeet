# 12.1 测试反馈前端修复交付记录

日期：2026-12-05｜输入：[12.1 bug 与修改建议](../../../docs/12.1%20bug与修改建议%281%29.docx)｜修复计划：[frontend_bugfix_plan_1201.md](../Plan/frontend_bugfix_plan_1201.md)
后端基线：`main`（`51ad6b1`，2026-12-02 后端修复已合入）；接口正文：[api.md](../../../backend/design_file/api.md)
本轮只修改前端与项目文档，**未修改 `backend/` 任何代码**。

## 1. 修复结果

| # | 测试反馈 | 处理结果 |
| --- | --- | --- |
| 1 | 公告关联招聘方向错误 | 公告表单移除“关联招聘”；招聘表单新增“关联公告（选填）”，发布时提交 `announcement_id`；编辑招聘不提交该字段，只读展示原关联。公告详情通过 `GET /recruitments?announcement_id=` 展示相关招聘预览与“查看相关招聘”入口，并新增独立的相关招聘列表页 | 
| 2 | 消息无红点 | 页头“消息”增加未读数红点，30 秒轮询；聊天页提交已读回执后立即通知页头刷新，与通知小喇叭分别计数 | 
| 3 | 注销后申请记录语义 | 注销说明改为：未结束招聘关闭、处理中申请撤回、已接受申请失效、名额与满员保留、记录匿名保留。申请列表识别“已注销用户”，隐藏师生身份、主页、联系与简历入口；新增“已接受申请已失效”通知展示与跳转 | 
| 4 | 审核驳回/删除公告后滚动条消失 | `Modal` 改为全局滚动锁计数，嵌套弹窗全部关闭后才恢复 `body.overflow`；`onClose` 用 ref 保存，避免内联函数导致重复加解锁 | 
| 5 | 通知只有 20 条 | 通知面板首屏最多 100 条（后端单页上限 50，自动补第二页），底部显示“已显示 X / Y 条”，可继续加载；未读数仍由独立接口统计，不受已加载条数限制 | 
| 6 | UI 文案冗余/不一致 | 统一“招聘/公告/申请/消息/删除/已注销用户”等术语；公告删除不再称“下架”；“内容治理后台”改为“内容管理”；删除确认只保留影响与不可恢复提示；新增[文案规范](../../../docs/ui-copy-guide.md) | 

## 2. 关键实现

### 2.1 招聘—公告关联

- 领域模型：`Job.announcementId`、`CreateJobInput.announcementId`、`JobQuery.announcementId`；`Announcement` 移除失效的 `recruitmentId`/`recruitmentAvailable`。
- 仓储：`toRecruitmentQuery` 映射 `announcement_id`；`toRecruitmentBody(input, withAnnouncement)` 仅在 `POST` 时携带 `announcement_id`，避免 `PATCH` 因未知字段报 400。
- 页面：`JobFormPage` 新建时从全部已发布公告中选择，编辑时只读展示 `LinkedAnnouncement`；`AnnouncementDetailPage` 展示前 6 条相关招聘；新增 `AnnouncementJobsPage`（`/announcements/:id/jobs`）分页展示全部相关招聘；`JobDetailPage` 增加“查看关联公告”。
- 兼容：旧公告的 `recruitment_id` 不再使用；后端兼容期内返回的 null/false 不再进入领域模型。

### 2.2 注销与匿名申请

- `mapPublicUser` 以 `uid` 为空判定 `cancelled`，展示名固定“已注销用户”；`Application.applicant` 同步。
- 匿名申请人：`JobApplicationsPage`、`ProfilePage`、`AdminPage` 隐藏师生身份；主页、联系入口按 `id` 为空自然不渲染；简历详情按 `resume === null` 展示“申请人已注销，原简历与补充说明已清除”。
- 通知：新增 `anonymous_acceptance_invalidated`；`anonymous_withdrawal` 跳转招聘申请列表的“已撤回”标签，`anonymous_acceptance_invalidated` 跳转“已失效”标签；`JobApplicationsPage` 支持 `?status=` 初始标签。
- 注销确认文案与后端实际行为一致，不再出现“仅保留统计”“已录取”等模糊表述。

### 2.3 通知面板与消息红点

- `NotificationBell` 改为自管列表：打开时重置并请求 `page_size=50`，总数超过 50 时自动补第二页（首屏最多 100 条），`已显示 X / Y 条`，`加载更多` 按页追加并按 id 去重；单条已读只更新本地条目，全部已读后本地全部置读。
- 修正通知跳转：`recruitment_deleted` 发给申请人，应去“我提交的申请”；`anonymous_*` 按招聘编号打开申请列表；`admin_removed` 归入发布者侧。
- 新增 `useChatUnread`：`/chat/conversations/unread-count` 30 秒轮询，并监听 `jiyu:chat-unread-changed` 事件；`ChatPage` 已读回执成功后派发事件。

### 2.4 滚动锁

`Modal` 使用模块级 `lockCount`：首个弹窗记录原 `overflow` 并设为 `hidden`，后续弹窗只计数；最后一个关闭时恢复原值。这同时覆盖：

- 审核详情弹窗上再打开驳回弹窗，成功后两个弹窗同时关闭；
- 公告删除后直接 `navigate` 导致弹窗随页面卸载；
- `onClose` 为内联函数导致 effect 重跑。

### 2.5 个人信息处理告知与个人资料标点

- 新增 `src/content/privacyNotice.ts` 作为告知唯一正文，按 SRS 3.1 整理适用范围、收集信息、处理目的、可见范围、委托发信、保存期限、用户权利、注销处理、安全措施与更新方式。
- 新增 `PrivacyNoticeDialog` / `PrivacyNoticeButton`：告知以弹窗呈现，使用 `createPortal` 挂到 `body`，可安全嵌在申请弹窗的勾选说明里；点击《个人信息处理告知》不会误触勾选框。
- 新增 `/privacy` 独立页面；账号菜单「个人中心」下方新增「个人信息处理告知」入口。
- 个人中心未确认提醒、申请弹窗勾选文案、登录/注册页底部说明中的《个人信息处理告知》均改为可点击阅读。
- 个人中心资料栏改为「姓名：顾艺」的格式。

## 3. 文件变更

新增：

- `src/pages/AnnouncementJobsPage.tsx`：公告下的相关招聘列表。
- `src/features/useChatUnread.ts`：聊天未读数轮询与页头刷新事件。
- `src/content/privacyNotice.ts`：个人信息处理告知唯一正文。
- `src/components/account/PrivacyNotice.tsx`：告知正文、弹窗与可点击入口。
- `src/pages/PrivacyPage.tsx`：告知独立页面（`/privacy`）。
- `docs/ui-copy-guide.md`：前端术语与文案规范。
- 本记录与修复计划。

主要修改：

- 数据层：`domain/models.ts`、`domain/validation.ts`、`data/ports.ts`（注释）、`data/http/mappers.ts`、`data/http/repository.ts`、`data/http/client.ts`。
- 页面：`AnnouncementFormPage`、`AnnouncementDetailPage`、`JobFormPage`、`JobDetailPage`、`JobApplicationsPage`、`ProfilePage`、`AdminPage`、`ChatPage`、`HomePage`、`PeerProfilePage`、`LoginPage`、`App.tsx`。
- 组件：`AppHeader`、`NotificationBell`、`Modal`、`CancelAccountDialog`、`PublishAnnouncementButton`、`ApplyDialog`。
- 路由：`App.tsx` 新增 `/announcements/:id/jobs`、`/privacy`。
- 文档：根 `README.md`、`Project_Progress_Record/README.md`、Sprint3 前端交付记录补充指向、`docs/ui-copy-guide.md`。

## 4. 验证

| 项 | 结果 |
| --- | --- |
| `npm run typecheck`（strict + noUnusedLocals） | 通过，0 error |
| Vite 开发服务器全量模块转换 | `src/` 下 66 个 TS/TSX 模块全部返回 200，无 Transform failed |
| 个人信息处理告知 | `/privacy` 页面、账号菜单入口、个人中心提醒、申请弹窗与注册页的告知链接均使用同一份 `privacyNotice.ts`；弹窗通过 portal 挂在 body，嵌套在申请弹窗中不会误触勾选 |
| `npm run build` | 本机 DSH 文件沙箱禁止 esbuild 启动子进程（`spawn EPERM`），未能执行；属环境限制，不是类型或代码错误。已用 typecheck + 全量模块转换覆盖编译检查 |
| 后端接口联调（公告关联招聘） | 本地 Django 已启动，并应用 `recruitments.0006`、`announcements.0004`、`applications.0005` 三个迁移（迁移前已用 `pg_dump` 备份到 `.tmp/jimeet_before_1201.dump`）。实测：创建公告 → 创建招聘并提交 `announcement_id` → 详情返回同一编号 → `PATCH` 后关联保持 → `GET /recruitments?announcement_id=` 返回该招聘；测试数据已删除。**通过** |
| 后端接口联调（其余 UI 流程） | 未做浏览器端真实点击回归；通知、聊天、注销匿名展示需前后端同时运行后人工复验 |
| 文案静态核对 | 已清理 UI 可见的“下架/治理/站内通知/账号已注销”等旧说法；剩余为代码注释与后端字段名 |

## 5. 联调复验清单

后端启动后按下列顺序复验：

1. 管理员发布两条公告；普通用户发布招聘时分别选择“不关联”和其中一条公告。
2. 招聘详情显示“查看关联公告”；公告详情显示相关招聘数量与前 6 条卡片；`/announcements/:id/jobs` 分页正确。
3. 编辑已关联招聘，表单只读展示公告，保存后关联保持；编辑请求体不含 `announcement_id`。
4. 两个账号互发消息：页头“消息”红点出现；打开会话触发已读回执后红点消失；刷新页面未读数仍正确。
5. 管理员在待审池打开审核详情并驳回，填写理由确认后页面仍可滚动；从公告详情或公告管理删除公告后同样可滚动；连续打开/关闭普通弹窗、申请详情弹窗无滚动锁残留。
6. 准备 60 条以上通知：面板首屏自动加载最多 100 条，底部“加载更多”可继续；全部已读后页头角标清零。
7. 普通账号投递一条申请并被接受，另一条保持处理中；注销后发布者申请列表显示“已注销用户”，两条分别变为“已失效/已撤回”，并收到两条通知；已接受人数与满员状态不变。
8. 打开账号菜单「个人信息处理告知」进入 `/privacy`；在个人中心提醒、申请弹窗、注册页点击《个人信息处理告知》均能阅读全文，关闭后回到原操作；个人中心资料显示「姓名：…」。

## 6. 已知边界

- 招聘关联公告只在发布时选择；编辑不可修改，公告删除后关联入口自动消失，招聘仍可独立查看。
- 通知面板按页加载，首次最多 100 条；后端单页上限 50，超出部分按需加载。
- 已注销用户的 `role` 仍由后端返回 null，前端统一隐藏身份标签，不用 `role` 做权限判断。
- 个人信息处理告知为按 SRS 3.1 整理的产品初稿，需项目负责人/学校确认正式口径；如需调整，只改 `src/content/privacyNotice.ts`。
- 生产构建需在不受沙箱限制的环境执行一次 `npm run build`，用于确认最终产物。

## 7. Push 前整理（2026-12-05）

### 7.1 目录与文档

| 项 | 状态 |
| --- | --- |
| 前端源码 | `src/content/privacyNotice.ts`（告知唯一正文）、`src/components/account/PrivacyNotice.tsx`（弹窗与入口）、`src/pages/PrivacyPage.tsx`（`/privacy` 页面）已归入既有 `content / components / pages` 分层 |
| 路由 | `App.tsx` 新增 `/announcements/:id/jobs`、`/privacy`；`/privacy` 公开可读，登录页底部也可进入 |
| 记录 | 本记录、[修复计划](../Plan/frontend_bugfix_plan_1201.md)、[文案规范](../../../docs/ui-copy-guide.md) 同步更新 |
| 说明 | 根 `README.md`、`Project_Progress_Record/README.md`、Sprint3 前端交付记录已更新目录、能力与已知边界 |
| 后端 | `git status backend` 为空，未修改 `backend/` 任何源码 |

### 7.2 临时文件清理

- 已删除本轮产生的临时文件：浏览器截图 profile、DOCX 提取图、调试脚本、`typecheck/build/integration` 输出、失败的部分 `dumpdata` 文件。
- 保留 `.tmp/jimeet_before_1201.dump`（迁移前 PostgreSQL 备份，118 KB），仅在需要回滚本地开发库时使用；`.tmp/` 已被 `.gitignore` 忽略，不会进入仓库。
- `.tmp/` 中此前已有的 `shots/`、`shots2/`、`acl-report/`、`jiyu.bundle`、`sync.bundle`、`dev-out.txt` 未删除，避免误删其他调试资料。
- `.gitignore` 增加 `~$*`，避免 Word 打开 `docs/12.1 bug与修改建议(1).docx` 时生成的锁文件被误提交。

### 7.3 Push 前检查清单

```powershell
npm run typecheck                 # 已通过：0 error
npm run build                     # 需在不受本机沙箱限制的终端执行（本机 esbuild spawn EPERM）
cd backend; python manage.py check  # 已通过：0 issues
git status --short                # 只应看到本次文档整理；backend/ 不应有改动
git status --ignored --short      # 确认 .tmp/、dist/、node_modules/ 被忽略
```

- 本地开发库已应用 `recruitments.0006`、`announcements.0004`、`applications.0005` 三个迁移，迁移前备份为 `.tmp/jimeet_before_1201.dump`。
- 后端服务（127.0.0.1:8000）与 Vite（127.0.0.1:5173）当前在运行；push 不需要停止，但提交前建议确认 `git status` 只包含预期文件。
- 建议提交信息：`docs: 整理 12.1 前端修复与个人信息处理告知记录`。

## 8. 后续

2026-12-07 的首页标题、手机端消息红点与头像需求确认见 [12.7 UI 微调记录](frontend_ui_tweak_1207.md)；2026-12-09 后端头像接口更新后的前端适配见 [12.9 头像适配记录](frontend_avatar_upload_record_1209.md)。
