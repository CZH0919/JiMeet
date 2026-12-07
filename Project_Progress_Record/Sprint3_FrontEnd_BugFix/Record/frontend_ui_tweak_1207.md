# 12.7 前端 UI 微调记录

日期：2026-12-07｜范围：首页标题、手机端消息红点、头像需求确认
基线：`main`（`f0d7f64`）｜接口契约：[api.md](../../../backend/design_file/api.md)

## 1. 本轮处理

| 项 | 反馈 | 处理结果 |
| --- | --- | --- |
| 1 | 首页标题「通知公告」改为「公告」 | `HomePage` 大标题改为「公告」，保留副标题「校内竞赛与活动公告」；同步更新 README 功能表与文案规范 |
| 2 | 手机端「消息」红点被遮挡 | 红点不再使用超出导航容器的负偏移绝对定位：手机端改为紧贴文字后的 8px 圆点，桌面端显示带数字的内联角标；不再被 `overflow-x-auto` 裁剪，也不额外挤占移动端导航宽度 |
| 3 | 用户可添加自己的头像 | 暂不实现。当前后端 `GET/PATCH /me` 没有头像字段，也没有公开图片上传/读取接口；纯前端 localStorage 头像只能本人浏览器可见，不能作为正式功能。待后端补充头像字段与上传接口后再做 |

## 2. 文件变更

- `src/pages/HomePage.tsx`：首页标题文案。
- `src/components/layout/AppHeader.tsx`：消息未读角标的响应式布局。
- `README.md`：首页功能表名称。
- `docs/ui-copy-guide.md`：公告标题统一为「公告」。
- 本记录。

## 3. 实现说明

### 3.1 标题

首页大标题固定为「公告」，副标题仍说明内容范围「校内竞赛与活动公告」。其他页面、通知与接口文案中的“公告”保持原义，不再使用“通知公告”指代首页。

### 3.2 消息红点

原实现使用 `absolute -right-2.5 -top-1`，角标超出导航项和 `nav` 的 `overflow-x-auto` 容器，移动端会被裁剪。

现改为：

```tsx
<span className="ml-1 inline-flex h-2 w-2 shrink-0 items-center justify-center rounded-full bg-danger ... sm:h-4 sm:min-w-4 sm:px-1">
  <span className="hidden sm:inline">{count}</span>
</span>
```

- 手机端：8px 红点紧贴「消息」文字，不超出导航容器，不靠负偏移。
- 桌面端：显示带数字的圆角角标，仍与文字在同一行。
- `aria-label` 保留完整未读条数，视觉隐藏数字不影响读屏。

### 3.3 头像

头像功能需要后端支持，原因是：

- `GET /me`、`PublicUser` 均无 `avatar` / `avatar_url` 字段；
- 现有文件接口只服务私有简历，不支持公开头像；
- `PATCH /me` 只接受 `nickname`、`email_notify_enabled`。

只在浏览器 `localStorage` 保存头像会让其他用户、其他设备看不到，容易造成“功能已完成”的误解，因此本轮不实现。后端补充头像字段与上传接口后，前端可在 `ProfilePage` 增加上传与预览、在 `AppHeader` / `JobDetailPage` / `ChatPage` / `PeerProfilePage` 统一渲染。

## 4. 验证

| 项 | 结果 |
| --- | --- |
| `npm run typecheck` | 通过，0 error |
| 首页标题 | 静态核对为「公告」 |
| 红点布局 | 静态核对：角标为导航项内联元素，不再使用负偏移，不受 `overflow-x-auto` 裁剪 |
| Vite / 生产构建 | 本机沙箱仍因 esbuild `spawn EPERM` 无法启动开发服务器或构建；需在普通终端执行 `npm run dev` / `npm run build` 复验 |
| 后端 | 未修改 `backend/` 任何代码 |

## 5. 已知边界

- 头像功能暂缓，等待后端接口；本轮不引入本机伪头像。
- 手机端红点为视觉提示，具体未读条数在桌面端显示；读屏仍可读取完整数字。
- 首页标题只改展示文案，路由与接口不变。
