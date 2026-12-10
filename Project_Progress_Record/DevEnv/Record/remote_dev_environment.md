# 远程开发环境搭建与验证记录

2026-12-05

## 背景与结论

组员建议把本地联调改成“服务在服务器上跑、本地浏览器经 SSH 隧道访问”，使代码、Django、Vite、PostgreSQL 都在远端 Linux 环境执行，避免本机与服务端环境差异。

结论：方案可行，已落地并验证。要点是**只需要一条 `ssh -L 5173:127.0.0.1:5173` 隧道**——前端统一请求相对路径 `/api/v1/...`，由服务器上的 Vite 代理转发给同机 Django，8000 与数据库端口无需暴露。组员口语中的“反向隧道”实为本地端口转发（`-L`），`-R` 才是反向。现有前端代理、Cookie 与 CSRF 配置无需改动。[使用手册](../../../docs/remote-dev.md)

## 目标主机与隔离

| 项 | 现状 |
| --- | --- |
| 主机 | 华为云 Ubuntu 22.04.5，2 vCPU / 7.4 GiB，根分区 40 GB（使用率约 68%） |
| 权限 | 账号 `guyi3818`，**无 sudo**，不能 `apt install` |
| 既有服务 | 同机已有他人维护的 staging：`/srv/jimeet-staging`（gunicorn 127.0.0.1:18081）+ nginx（80） |
| 既有数据库 | 系统 PostgreSQL 15.19 监听 127.0.0.1:5432，但该账号无数据库角色，无法创建库 |
| 结论 | 全部资源放在 `~/projects/jimeet`、`~/pgdata`、tmux 会话内，**不触碰 5432、`/srv`、80/18081** |

## 环境搭建

| 组件 | 处理方式 | 结果 |
| --- | --- | --- |
| Python | 系统仅 3.10，Django 6.1.2 要求 ≥3.12；用 `uv` 装到用户目录，无需 root | CPython 3.12.16，`backend/.venv` |
| 后端依赖 | `uv pip install --index-url https://mirrors.aliyun.com/pypi/simple/ -r requirements/base.txt`（官方源到 Fastly 超时） | Django 6.1.2 / psycopg 3.3.6 / DRF 3.18.3 |
| 前端依赖 | 系统 Node 20.20.2；`npm ci --registry=https://registry.npmmirror.com` | 16 秒完成，139 个包 |
| 数据库 | `/usr/lib/postgresql/15/bin/initdb` 建私有集群 `~/pgdata`，端口 55432，`listen_addresses=127.0.0.1`，host 认证 scram | 库 `jimeet`、角色 `jimeet`，口令存 `~/.pgpass_jimeet` 与 `backend/.env`（0600） |
| 迁移与字典 | `manage.py migrate`、`seed_tags` | 全部迁移应用，19 个标签 |
| 运行方式 | tmux 会话 `jimeet`：`api`(127.0.0.1:8000)、`web`(127.0.0.1:5173)、`shell` | 三个端口均只监听回环 |

代码通过本地 `git bundle` 传到服务器克隆，未使用校内 GitLab——该域名在云主机上无法解析（`git.tongji.edu.cn` NXDOMAIN）。

## 验证结果

| 验证项 | 方式 | 结果 |
| --- | --- | --- |
| 服务健康 | 隧道内 `GET /api/v1/healthz` | 200，`data.status=ok`（含数据库查询） |
| 前端资源 | 经隧道请求 `/`、`/src/main.tsx`、`/src/pages/HomePage.tsx`、`/src/index.css`、`/logo.png`、`/jobs` | 均 200，Tailwind 与模块转换正常 |
| 登录与写库 | 隧道内 `GET /auth/csrf` → `POST /auth/login` → `PATCH /me` 改昵称 | 200；随后在服务器数据库直接查询到新昵称，证明写入落在远端库 |
| 热更新通道 | 本地向 `ws://127.0.0.1:5173/` 发起 `vite-hmr` 子协议握手 | 连接成功并收到 `{"type":"connected"}` |
| 发信配置 | 账号持有人填写 `backend/.env` 三项后执行 `check_registration_mail` | `验证码 SMTP 正常：最近 15 分钟，已完成 0 次，失败 0 次`（TLS + 认证通过） |
| 单命令启动 | `scripts/dev.ps1 -Port 5174` 在二次端口上跑通 | 自动检查/拉起、建隧道、healthz 200 |

注册验证码的真实投递（DirectMail 受理并进收件箱）由使用者在浏览器走一次注册流程确认，本次未代发。

## 新增与修改的文件

| 文件 | 说明 |
| --- | --- |
| `docs/remote-dev.md` | 远程开发手册：原理图、现状、日常使用、改代码两种方式、常用命令、排错表、安全边界、脚本清单 |
| `scripts/dev.ps1` / `scripts/dev.cmd` | 日常入口：检查服务器 → 必要时整套拉起 → 建隧道 → 打开浏览器 |
| `scripts/tunnel.ps1` / `scripts/tunnel.cmd` | 只建隧道（前台），支持换本地端口 |
| `scripts/sync-to-server.ps1` / `scripts/sync.cmd` | 已提交代码打包同步到服务器副本（bundle → scp → fetch + 硬重置） |
| `scripts/remote/dev_up.sh` | 拉起私有 PostgreSQL 与 tmux 三窗口 |
| `scripts/remote/dev_down.sh` | 停 tmux 会话，可选 `--with-db` |
| `scripts/remote/dev_status.sh` | 端口、数据库、healthz、Vite、版本自检 |
| `scripts/remote/set_smtp.sh` | 交互式写入 DirectMail 凭据（不回显），改写后重启并校验 |
| `README.md` | 新增 4.5 远程开发；目录结构补 `docs/`、`scripts/`；已知边界补进程/同步/发信三条；交付记录补链接 |

对应提交：`84a5b0b`、`46aed28`、`e770c78`、`a7bf2c8`、`1fe9d78`、`eb24eca`（本地提交，未推送远端）。

## 已知边界

| 项 | 说明 |
| --- | --- |
| 进程保活 | tmux 抗断 SSH、抗关闭本地电脑，但**不随服务器重启恢复**；重启后执行 `dev.cmd` 或 `dev_up.sh` |
| 代码同步 | 服务器跑自己的克隆副本；本地改动必须先 commit 再 `sync.cmd`，未提交内容不会同步 |
| 依赖不可复用 | Windows 的 `node_modules`（含 rollup win32 二进制）与 `backend/.venv` 不能拷到 Linux，已在服务器重新安装 |
| 测试账号 | `2150001@tongji.edu.cn`（管理员）、`2150002@tongji.edu.cn`（学生）由 `/auth/dev-login` 创建后初始化密码，**未经邮箱验证**，仅用于联调 |
| 发信额度 | 单邮箱每日 10 次、单 IP 每小时 10 次、全局每日 100 次；同邮箱 60 秒冷却，验证码 5 分钟有效 |
| 网络差异 | 云主机访问 PyPI 官方源不稳定，需走国内镜像；校内 GitLab 域名不可解析 |

## 凭据与交接

DirectMail 发信账号与 SMTP 专用密码仅由账号持有人本人写入服务器 `~/projects/jimeet/backend/.env`（权限 0600、已被 `.gitignore` 忽略），未写入前端、未提交仓库、未在会话或本文档中留存明文。需要轮换时重跑 `set_smtp.sh` 覆盖即可。

## 回滚

```bash
ssh jiyu
bash ~/projects/jimeet/scripts/remote/dev_down.sh --with-db   # 停服务与私有集群
rm -rf ~/pgdata ~/projects/jimeet                            # 删除私有数据与代码副本
```

本地删除 `docs/`、`scripts/` 相关文件并回退对应提交即可；服务器上未改动任何系统级配置、防火墙或其他用户的部署。

## 2026-12-09 补充：执行策略拦截与 `.cmd` 包装器

代码几轮更新后，直接运行 `.\scripts\sync-to-server.ps1` 报错：

```
无法加载文件 D:\code\jimeet\jiyu\scripts\sync-to-server.ps1。文件未进行数字签名。
无法在当前系统上运行此脚本。
```

> 报错里的路径是当时这台 Windows 客户端的克隆位置，换机器就会不同；本节只描述**本地客户端**，服务器侧不受影响。

原因有两个条件同时成立：本机执行策略为 `RemoteSigned`（`Get-ExecutionPolicy -List` 中 `LocalMachine` 为该值、其余 Scope 未设置），且仓库内文件普遍带 Zone.Identifier（“来自 Internet”标记，实测 347 个文件中 346 个带标记）。`RemoteSigned` 对带该标记的未签名脚本一律拒绝。

处理方式（不修改系统策略，不需要管理员权限）：

1. 一次性去掉标记：`Get-ChildItem scripts -Recurse -Filter *.ps1 | Unblock-File`；
2. 新增三个 `.cmd` 薄包装器 `scripts/dev.cmd`、`scripts/sync.cmd`、`scripts/tunnel.cmd`，内部用 `-NoProfile -ExecutionPolicy Bypass -File` 调起同名 `.ps1` 并透传参数，因此重新下载/重新克隆后仍可直接使用。`.cmd` 与 `.ps1` 逻辑只有一份，包装器不含业务代码。

同时把 README 4.5、`docs/remote-dev.md` 的命令示例统一改为 `.cmd`，排错表新增“未进行数字签名 / 在此系统上禁止运行脚本”一行；`sync-to-server.ps1` 增加迁移自检，检测到待执行迁移时自动 `migrate`（本次头像功能 `accounts.0008` 即由此应用）。验证：`scripts\sync.cmd` 成功把 `main`（含头像功能与 `accounts.0008` 迁移）同步到服务器，`dev.cmd` 在备用端口跑通。
