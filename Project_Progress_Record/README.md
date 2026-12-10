# 交付记录索引

本目录按迭代存放计划（`Plan/`）与交付记录（`Record/`）。文件名与日期以文件内首行为准；接口契约与运行约定以[后端接口正文](../backend/design_file/api.md)为唯一正文。

| 阶段 | 目录 | 主要内容 |
| --- | --- | --- |
| Sprint 1 后端 | [`Sprint1_BackEnd/`](Sprint1_BackEnd/) | 基线与数据模型、招聘、申请、处理流程、通知；`Plan/sprint1_backend_plan.md`、`Record/sprint1_delivery.md` |
| Sprint 1→2 后端 | [`Sprint1_to_2_BackEnd/`](Sprint1_to_2_BackEnd/) | 阶段间测试计划、文档与测试记录 |
| Sprint 2 后端 | [`Sprint2_BackEnd/`](Sprint2_BackEnd/) | 基线、认证、交接、主流程、通知、验收，以及阶段 1–3 复查修复 |
| Sprint 2 前端 | [`Sprint2_FrontEnd/`](Sprint2_FrontEnd/) | 前端适配与验收记录 |
| Sprint 2→3 邮箱验证 | [`Sprint2_to_3_MailVerify_BackEnd/`](Sprint2_to_3_MailVerify_BackEnd/) | 注册邮箱验证码的计划与交付 |
| Sprint 3 后端 | [`Sprint3_BackEnd/`](Sprint3_BackEnd/) | 认证、公告投稿、简历与申请、聊天、留存与注销、最终交付，以及前端交接说明 |
| Sprint 3 后端修复 | [`Sprint3_BackEnd_BugFix/`](Sprint3_BackEnd_BugFix/) | 缺陷修复计划与修复记录 |
| Sprint 3 发信变更 | [`Sprint3_BackEnd_MailVerify/`](Sprint3_BackEnd_MailVerify/) | 验证码发信切换到阿里云 DirectMail 的变更记录 |
| Sprint 3 前端 | [`Sprint3_FrontEnd/`](Sprint3_FrontEnd/) | Sprint 3 前端适配与交付记录 |
| Sprint 3 前端修复 | [`Sprint3_FrontEnd_BugFix/`](Sprint3_FrontEnd_BugFix/) | 12.1 测试反馈的前端修复、个人信息处理告知补充、12.7 UI 微调、12.9 头像适配与整理记录 |
| Sprint 3 用户头像（后端） | [`Sprint3_User_Avatar_Upload/`](Sprint3_User_Avatar_Upload/) | 头像上传/替换/删除与鉴权读取的需求标准、接口实现与测试记录 |
| 开发环境 | [`DevEnv/`](DevEnv/) | 远程开发环境（服务器运行 + SSH 隧道）搭建与验证记录 |

相关说明文档：

- 项目总览与启动方式：[`README.md`](../README.md)
- 远程开发手册：[`docs/remote-dev.md`](../docs/remote-dev.md)
- 前端文案规范：[`docs/ui-copy-guide.md`](../docs/ui-copy-guide.md)
- 个人信息处理告知正文：[`src/content/privacyNotice.ts`](../src/content/privacyNotice.ts)
- 头像上传前端记录：[`Sprint3_FrontEnd_BugFix/Record/frontend_avatar_upload_record_1209.md`](Sprint3_FrontEnd_BugFix/Record/frontend_avatar_upload_record_1209.md)
- 后端部署与运维：[`backend/deploy/README.md`](../backend/deploy/README.md)
- Django + PostgreSQL 环境配置手册：[`file/django-env-setup.md`](../file/django-env-setup.md)
