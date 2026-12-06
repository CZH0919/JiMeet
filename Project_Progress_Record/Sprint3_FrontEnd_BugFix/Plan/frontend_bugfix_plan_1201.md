# 12.1 测试反馈前端修复计划

日期：2026-12-05｜输入：[12.1 bug 与修改建议](../../../docs/12.1%20bug与修改建议%281%29.docx)｜接口正文：[api.md](../../../backend/design_file/api.md)（2026-12-02 后端修复后）

本轮只改前端与项目文档，**不修改 `backend/` 任何代码**。后端已在 `51ad6b1` 完成公告关联方向调整、注销匿名留存与通知补充，前端按新契约适配。

## 1. 问题与处理

| # | 测试反馈 | 根因 / 现状 | 前端处理 | 主要文件 |
| --- | --- | --- | --- | --- |
| 1 | 公告关联招聘方向错误 | 旧前端在发布公告时选 `recruitment_id`；后端已改为发布招聘时选 `announcement_id`，公告详情用 `GET /recruitments?announcement_id=` 查询 | 公告表单移除关联招聘；招聘表单新增关联公告（仅新建时可选）；公告详情展示相关招聘入口与列表页；招聘详情展示关联公告入口 | `AnnouncementFormPage`、`JobFormPage`、`AnnouncementDetailPage`、新增 `AnnouncementJobsPage`、`ports/repository/mappers/models/validation` |
| 2 | 消息无红点 | 仅进入消息页后显示未读数，主导航无标记 | 页头「消息」按站内通知同款红点展示跨会话未读数，30 秒轮询并在已读回执后立即刷新 | `useChatUnread`、`AppHeader`、`ChatPage` |
| 3 | 注销后申请记录语义 | 后端已保留申请条目：处理中→已撤回、已接受→已失效，名额与满员不变，并分别通知发布者 | 注销说明改为准确表述；申请列表识别“已注销用户”并隐藏身份、主页、联系与简历入口；新增 `anonymous_acceptance_invalidated` 通知展示与跳转 | `CancelAccountDialog`、`JobApplicationsPage`、`ProfilePage`、`NotificationBell`、`labels/models/mappers` |
| 4 | 审核驳回/删除公告后滚动条消失 | 两个 `Modal` 同时打开时各自保存/恢复 `body.overflow`，关闭顺序不同会把 `hidden` 写回 `body` | 改为全局滚动锁计数：最后一个弹窗关闭时才恢复原值，并避免 `onClose` 变化导致锁重复执行 | `components/ui/Modal.tsx` |
| 5 | 通知只有 20 条 | 面板固定请求 `pageSize=20`，无更多入口 | 首屏最多 100 条（单页 50 自动补第二页），底部显示已加载/总数并支持继续加载；打开面板刷新，已读本地更新 | `NotificationBell` |
| 6 | UI 文案冗余/不一致 | 同一功能存在“下架/删除”“治理/管理”“账号已注销/已注销用户”等不同说法；部分说明重复字段提示 | 统一术语与按钮文案，删除复述型小字，保留规则、格式、隐私、时限等必要提示；新增文案规范 | 各页面与组件、`docs/ui-copy-guide.md` |

## 2. 接口变更对照（前端）

| 接口/字段 | 变化 | 前端落点 |
| --- | --- | --- |
| `POST /recruitments` `announcement_id` | 新建时可选一条已发布、未删除公告 | `CreateJobInput.announcementId` → `toRecruitmentBody` |
| `PATCH /recruitments/{id}` | 不接受 `announcement_id`，保留原关联 | 编辑提交不携带该字段；表单只读展示已关联公告 |
| `GET /recruitments?announcement_id=` | 按公告分页查询相关招聘；公告不存在/已删除 404 | `JobQuery.announcementId`；公告详情与相关招聘页 |
| `RecruitmentDetail.announcement_id` | 可空；公告删除后为 null | `Job.announcementId` |
| `Announcement` 的 `recruitment_id`/`recruitment_available` | 兼容期固定 null/false，不再表达关联 | 从领域模型与页面移除 |
| 通知 `anonymous_acceptance_invalidated` | 招聘发布者收到“原录取因申请人注销已失效” | 通知类型、文案、图标与跳转 |
| `GET /notifications` | 后端单页上限 50，支持分页 | 面板增量加载 |

## 3. 文案与交互约定

- 对象统一称「招聘」「公告」「申请」「消息」「发布者」；动作统一为「发布、申请、处理、删除、关闭」。
- 不再使用「下架」指代公告删除；统一为「删除」，管理员入口标注「管理员删除」。
- 注销用户统一显示「已注销用户」，不显示师生身份、主页、联系与简历入口。
- 删除确认只保留影响范围与不可恢复提示，不复述实现细节。
- 字段说明只补充用户看不出的规则（字数、格式、时限、隐私），不复述标签。

完整术语表见 [`docs/ui-copy-guide.md`](../../../docs/ui-copy-guide.md)。

## 4. 验证计划

1. `npm run typecheck`（strict + noUnusedLocals）与 `npm run build`。
2. 静态核对：所有 `recruitment_id` 旧字段、旧通知类型、20 条限制、`ROLE_LABEL[...role]` 对已注销用户的调用均已清理。
3. 接口联调（后端可用时）：
   - 发布招聘时选择公告 → 招聘详情显示关联公告 → 公告详情列出该招聘 → 相关招聘页分页。
   - 编辑招聘不再提交 `announcement_id`，关联保持。
   - 两个账号互发消息 → 页头「消息」红点出现 → 打开会话后红点消失。
   - 管理员驳回投稿、删除公告后页面仍可滚动；删除招聘、普通弹窗不受影响。
   - 通知超过 50 条时可继续加载，全部已读后角标清零。
   - 注销账号后，发布者申请列表显示「已注销用户」，处理中→已撤回、已接受→已失效，并收到通知。
4. 将结果写入交付记录，并同步根 README 与记录索引。

## 5. 补充：个人信息处理告知入口（2026-12-05）

使用反馈指出，页面只写了《个人信息处理告知》名称，没有可阅读的正文入口。补充方案：

- 新增 `src/content/privacyNotice.ts` 作为唯一正文，按 SRS 3.1 的收集范围、可见范围、180 天申请留存、6 个月聊天留存、注销与审计规则整理。
- 新增可复用弹窗（portal 到 body）与 `/privacy` 页面；账号菜单「个人中心」下方增加入口。
- 个人中心提醒、申请弹窗、注册页中的《个人信息处理告知》改为可点击阅读。
- 个人中心资料栏统一为「姓名：顾艺」的标签格式。
