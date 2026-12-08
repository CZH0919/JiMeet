# 用户头像上传功能交付记录（后端）

日期：2026-11-23｜实施：zf｜执行依据：[用户头像上传需求与接口标准](../Plan/user_avatar_upload_requirements.md)｜状态：已完成

## 1. 实现范围（仅后端）

个人信息处支持用户上传、替换、删除自定义头像图片，并支持任意登录用户按公开编号读取头像；本人资料返回头像元数据。前端上传控件与默认头像展示不在本次范围。

## 2. 核心修改

### 2.1 数据层（`backend/apps/accounts/models.py`，迁移 `accounts.0008`）

`app_user` 新增 4 个可空头像字段：`avatar_file`（存储相对路径）、`avatar_type`（jpeg/png/webp）、`avatar_size`（≤2 MiB CHECK）、`avatar_updated_at`；表级 CHECK 保证格式白名单、大小上限与三字段同空/同非空一致性。历史账号全部兼容（默认为空）。

### 2.2 文件层（`backend/apps/files/validators.py`、`storage.py`）

- 校验：扩展名白名单（jpg/jpeg→jpeg、png、webp，缺失或不支持 `type`）；非空且 ≤2 MiB（`size`）；**文件特征须与扩展名声明一致**（JPEG `FF D8 FF`、PNG 签名、WebP `RIFF…WEBP`，不一致 `signature`），客户端 Content-Type 不作信任依据。
- 存储：独立私有目录 `AVATAR_FILE_ROOT`（默认 `backend/var/avatars`，测试用独立临时目录），路径 `avatars/<年>/<月>/<uuid>.<ext>` 随机排他创建（0600），`_checked_avatar_path` 拒绝绝对路径与符号链接逃逸；`staged_avatar` 暂存、失败清理；`open_avatar`/`discard_avatar` 支撑读取与替换后清理。

### 2.3 服务与接口（`backend/apps/accounts/services.py`、`serializers.py`、`views.py`、`urls.py`）

- `replace_avatar`：新文件先落盘、头像字段更新与事务同提交，成功后清理旧文件；失败保留原头像并清理半成品。`clear_avatar`：清空字段并删文件，未上传幂等。两者均在事务内以行锁重读当前头像路径，串行化并发替换/删除，避免清理过期旧路径残留孤儿文件。
- `POST /me/avatar`（multipart，单文件字段 `avatar`，非 multipart 415）、`DELETE /me/avatar`（幂等）、`GET /avatars/{uid}`（登录后可读，图片流，404 语义同标准）。
- `profile_data` 新增 `avatar` 元数据（`null` 或 `{"type","size","updated_at"}`），注册/登录/`GET /me` 响应统一生效；不返回存储路径与原始文件名。

### 2.4 接口文档（`backend/design_file/api.md`）

概览表新增 3 个路径；§4.6 本人资料含 `avatar` 字段说明；新增 §4.9 用户头像契约章节。

## 3. 测试结果

| 范围 | 结果 |
| --- | --- |
| 头像测试 `tests/accounts/test_avatar.py`（15 项） | 全部通过：三格式上传与下载字节回环、整体替换清理旧文件、删除幂等与 404、空/超限/伪造特征/伪造扩展名/不支持格式/缺文件/多文件/未知字段/非 multipart 拒绝且原头像不变无残留、2 MiB 边界、写盘失败与替换事务失败保留原头像并清理半成品、未登录 401、缺失用户/头像 404、篡改存储路径 404、管理员无额外读写权、资料仅暴露元数据、表级约束（非法格式/超限/一致性）、并发替换仅保留最终头像无孤儿文件 |
| 共享回归 `tests` 全量 | **426 项全部通过**（原 350 + 头像 15 + 分支既有注销/聊天等用例；含 2 处 profile 字段集合断言随新字段更新） |
| 系统检查、迁移差异检查 | 通过、无差异（`accounts.0008` 已应用于场景库） |

## 4. 设计决策

与需求标准第 7 章一致：JPEG/PNG/WebP、2 MiB 上限；任意登录用户可读头像（展示信息）；不保留原始文件名；默认头像以 `avatar: null` 交前端渲染；读写均不记审计（展示与自助资料管理）；替换/失败一致性沿用简历文件模式；头像上传不要求隐私告知确认。

## 5. 剩余事项

- 前端上传控件与展示联调由前端负责；后端接口已按 api.md §4.9 可用。
- 并发替换/删除已由行锁串行化（含专项用例），正常与失败路径均无孤儿文件；进程崩溃等异常断电场景的孤儿文件仍依赖周期性兜底清理，如需该任务可复用 `apps/files/jobs.py` 模式扩展（与简历文件口径一致，本次范围外）。
