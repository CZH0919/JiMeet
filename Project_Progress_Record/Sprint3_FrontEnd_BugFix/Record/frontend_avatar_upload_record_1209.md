# 12.9 前端头像上传适配记录

日期：2026-12-09｜范围：个人头像上传、替换、删除与全局展示
后端基线：`main`（`192468f`，含 `00a2e73` 头像上传与 `49f8848` 并发修复）
接口正文：[api.md §4.9](../../../backend/design_file/api.md)｜后端需求：[user_avatar_upload_requirements.md](../../Sprint3_User_Avatar_Upload/Plan/user_avatar_upload_requirements.md)

## 1. 交付结果

| 能力 | 实现 |
| --- | --- |
| 上传 / 替换 | 个人中心头像右上角相机按钮打开「个人头像」弹窗；选择 JPG / PNG / WebP（≤2 MB）后即时预览，调用 `POST /me/avatar`（multipart 单文件 `avatar`） |
| 删除 | 弹窗内「删除头像」调用 `DELETE /me/avatar`，恢复昵称首字默认展示 |
| 本人展示 | 页头账号按钮、个人中心资料卡显示本人头像；上传后无需刷新，`avatar.updated_at` 变化触发图片重载 |
| 他人展示 | 招聘详情发布者、对方主页、聊天会话列表与聊天头部、申请列表申请人显示头像 |
| 默认头像 | 未上传、接口 404、未登录或图片加载失败时回退昵称首字；不阻塞页面 |
| 校验提示 | 前端先校验格式与 2 MB 上限；服务端 `INVALID_AVATAR_FILE` 的 `type/size/signature` 映射为中文提示 |

后端上传不要求隐私告知确认；头像属对外展示信息，任意已登录用户可按公开编号读取，读取接口不写审计。

## 2. 关键实现

### 2.1 数据与接口

- `domain/models.ts`：新增 `AvatarInfo`（`type/size/updatedAt`）与 `User.avatar`。
- `data/http/mappers.ts`：`GET /me`、登录、注册响应中的 `avatar` 元数据映射；未上传或字段不完整为 `null`。
- `data/http/repository.ts`：`POST /me/avatar`、`DELETE /me/avatar`，成功后返回最新本人资料。
- `data/ports.ts`：`AuthRepository.uploadAvatar/removeAvatar`；`UserRepository.avatarUrl(uid)` 统一头像地址。
- `data/http/client.ts`：`avatarFileUrl`、`INVALID_AVATAR_FILE` 及 reason 文案。
- `features/useAuth.ts`：上传/删除后同步 session 中的 `user`，页头与个人中心立即更新。

### 2.2 头像组件

`components/account/Avatar.tsx`：

- `uid` 存在且已登录时请求 `GET /avatars/{uid}`；
- `avatar === null`（本人已知未上传）、`uid` 为空（已注销）、未登录或 `onError` 时回退昵称首字；
- 使用 `avatar.updated_at` 作为 `img` 的 key，替换头像后强制重新加载；
- 预置 `xs/sm/md/lg/xl` 尺寸，覆盖页头、资料卡、申请列表、发布者、对方主页与聊天。

`components/account/AvatarDialog.tsx`：

- 文件选择、客户端校验、`URL.createObjectURL` 预览与释放；
- 上传/删除按钮分别维护 busy 状态，失败保留弹窗与原头像；
- 删除为幂等操作，未上传时按钮不显示。

### 2.3 展示位置

- `AppHeader`：页头账号按钮。
- `ProfilePage`：个人资料卡 + 相机编辑入口 + 头像弹窗；「待处理申请」列表申请人。
- `JobDetailPage`：招聘发布者。
- `PeerProfilePage`：对方主页。
- `ChatPage`：会话列表与当前会话头部。
- `JobApplicationsPage`：申请人列表。

### 2.4 个人信息处理告知

`content/privacyNotice.ts` 增补头像相关说明：收集范围（JPG/PNG/WebP、≤2 MB）、对外展示范围、保存与删除方式，更新日期改为 2026-12-09。

## 3. 文件变更

新增：

- `src/components/account/Avatar.tsx`
- `src/components/account/AvatarDialog.tsx`
- 本记录

修改：

- `src/domain/models.ts`、`src/domain/validation.ts`
- `src/data/ports.ts`、`src/data/http/client.ts`、`src/data/http/mappers.ts`、`src/data/http/repository.ts`、`src/data/http/chat.ts`
- `src/features/useAuth.ts`
- `src/components/layout/AppHeader.tsx`
- `src/pages/ProfilePage.tsx`、`JobDetailPage.tsx`、`PeerProfilePage.tsx`、`ChatPage.tsx`、`JobApplicationsPage.tsx`
- `src/content/privacyNotice.ts`
- `README.md`、`Project_Progress_Record/README.md`、`docs/ui-copy-guide.md`

## 4. 验证

| 项 | 结果 |
| --- | --- |
| `npm run typecheck`（strict + noUnusedLocals） | 通过，0 error |
| 后端接口 | 按 api.md §4.9 核对：multipart 单文件、2 MiB、JPG/PNG/WebP、`avatar` 元数据、删除幂等、图片流鉴权 |
| 真实联调 | **未执行**：本机 PostgreSQL 服务当前为停止状态，沙箱内无权限启动，`manage.py` 无法连接数据库；需在数据库启动后按下方清单复验 |
| 后端代码 | 未修改 `backend/` 任何源码 |

### 联调复验清单

1. 个人中心 → 相机按钮 → 选择 JPG/PNG/WebP → 预览 → 保存；页头与资料卡立即显示新头像。
2. 再次上传另一张图片，确认旧文件被替换、头像更新；刷新页面后仍显示新头像。
3. 删除头像 → 恢复昵称首字；再次删除幂等。
4. 用另一个账号查看招聘详情、对方主页、聊天列表与申请列表，确认头像可见；未上传用户显示首字。
5. 选择 >2 MB、GIF/PDF、伪造扩展名文件，确认前端/后端提示明确且原头像不变。
6. 未登录访问页面时只显示默认头像，不出现 401 图片请求。

## 5. 已知边界与后续

- 头像仅对已登录用户可见；未登录页面回退默认头像，不发起图片请求。
- 已注销用户的 `uid` 为空，头像组件按默认头像展示。
- **后端注销流程目前未清理 `avatar_file` 等字段与文件**：前端隐私告知只承诺“删除头像时删除文件”，并注明注销后头像不再对外展示；建议后端在注销事务中清理头像字段与文件，避免孤儿文件。
- 上传失败保留原头像；前端不做本地缓存，刷新后以 `GET /me` 为准。
