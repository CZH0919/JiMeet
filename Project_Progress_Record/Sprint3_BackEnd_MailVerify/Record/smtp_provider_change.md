# 注册与登录验证码发信服务变更记录

2026-12-03

## 配置变更

注册和登录验证码改由阿里云邮件推送（DirectMail）发送。环境模板与 Django 默认主机统一为华东 1（杭州）的 `smtpdm.aliyun.com`，端口为 `465`，使用隐式 TLS。收件邮箱仍限 `@tongji.edu.cn`，前端沿用现有发码、验码和登录接口。[环境模板](../../../backend/.env.example) · [接口正文](../../../backend/design_file/api.md#4-基础与账号接口)

## 验证结果

| 验证项 | 结果 |
| --- | --- |
| 配置与认证 | 验证了默认主机、端口、加密方式和显式主机覆盖。通过 `check_registration_mail` 使用实际配置完成 SMTP 连接与认证。 |
| 真实投递 | 开发环境的注册发码接口返回 HTTP 200，DirectMail 已受理一封验证码邮件，收件人确认邮件进入同济邮箱收件箱。 |
| 后端回归 | PostgreSQL 隔离测试库全量 411 项通过，Django 系统检查通过。 |

## 部署交接

`JIMEET_SMTP_USER` 与 `JIMEET_SMTP_FROM` 填写同一发信地址，`JIMEET_SMTP_PASSWORD` 填写对应的 SMTP 专用密码。模板中的这三项均留空，团队 Git 忽略 `backend/.env`。

实际账号和密码仅存于后端私有配置或部署密钥管理中，仅向指定部署负责人交接。禁止提交到 Git 仓库、写入前端配置、在群聊中发送或转发给他人。正式环境上线时使用其运行配置复核连接与实际投递。[后端部署手册](../../../backend/deploy/README.md#1-配置与启动)
