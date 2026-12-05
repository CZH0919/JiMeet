# 远程开发环境（服务与数据库都在服务器，浏览器只做渲染）

本文对应“组员建议”的落地方案：**代码、Django、Vite、PostgreSQL 全部跑在 Linux 服务器上，本地只保留浏览器和一条 SSH 隧道**。
配置已于本次会话完成，可直接按第 3 节使用。

---

## 1. 原理

```
本地 Windows                                   服务器 121.36.228.209 (Ubuntu 22.04)
┌─────────────┐   ssh -L 5173:127.0.0.1:5173   ┌──────────────────────────────┐
│ 浏览器       │ ─────────────────────────────► │ Vite      127.0.0.1:5173     │
│ 127.0.0.1:5173│                               │   │ /api/v1 反向代理         │
└─────────────┘                                │   ▼                          │
                                               │ Django    127.0.0.1:8000     │
                                               │   │                          │
                                               │   ▼                          │
                                               │ PostgreSQL 127.0.0.1:55432   │
                                               └──────────────────────────────┘
```

关键点：

- **只需要一条隧道（5173）**。页面的接口请求是相对路径 `/api/v1/...`，由服务器上的 Vite 代理转发给同一台机器上的 Django，再访问同一台机器上的 PostgreSQL。8000 和 55432 不需要也不应该映射出来。
- `ssh -L` 是**本地端口转发**（把本地端口指到远端服务）；组员说的“反向隧道”严格讲是 `ssh -R`，方向相反。日常口语混用不影响结论。
- 浏览器看到的是 `http://127.0.0.1:5173`，同源、Cookie、CSRF 全部按原有逻辑工作，**前端代码和后端代码都不用改**。
- Vite 的 HMR（热更新）走页面同端口的 WebSocket，同一条隧道即可覆盖。

与本地开发相比的差别：

| 项 | 本地开发 | 现在的远程开发 |
| --- | --- | --- |
| 代码运行位置 | `D:\code\jimeet\jiyu` | `~/projects/jimeet`（服务器） |
| 数据库 | 本地 PostgreSQL 5432 | 服务器私有 PostgreSQL 55432 |
| 依赖 | Windows 的 `node_modules` / `backend/.venv` | Linux 上重新安装（平台二进制不同，不能拷） |
| 浏览器地址 | 127.0.0.1:5173 | 127.0.0.1:5173（经隧道，内容来自服务器） |
| 断网/隧道断开 | 不影响 | 页面打不开，但服务器进程继续运行，重连隧道即可 |

---

## 2. 已配置的内容（现状）

| 项 | 值 |
| --- | --- |
| SSH 别名 | `jiyu`（`~/.ssh/config` 中 `Host jiyu`，密钥 `~/.ssh/jiyu_ed25519`） |
| 仓库目录 | `~/projects/jimeet`（git 克隆，`main` @ `808d0f1`） |
| Python | 3.12.16，由 `uv` 安装在 `~/.local`（系统只有 3.10，Django 6.1.2 要求 ≥3.12），虚拟环境 `backend/.venv` |
| Node | 20.20.2（系统自带），前端依赖用 `npm ci` 从 npmmirror 安装 |
| PostgreSQL | 15.19 私有集群，数据目录 `~/pgdata`，端口 **55432**，只监听 127.0.0.1 |
| 数据库/账号 | 库 `jimeet`，角色 `jimeet`，口令在 `backend/.env` 与 `~/.pgpass_jimeet`（0600） |
| Django | `backend/.env`（gitignore，0600），`DEBUG=true`，`runserver 127.0.0.1:8000` |
| Vite | `node_modules/.bin/vite --host 127.0.0.1 --port 5173 --strictPort` |
| 进程管理 | tmux 会话 `jimeet`，窗口 `api` / `web` / `shell` |
| 迁移 | 已执行 `migrate` 与 `seed_tags`（19 个标签） |
| 测试账号 | 见第 3.3 节 |

**为什么另起一个 55432 的库，而不用机器上已有的 5432**：

- 该账号 `guyi3818` 在 5432 实例里没有数据库角色，也没有 `sudo`，无法创建；
- 5432 与 `/srv/jimeet-staging`（gunicorn 18081 + nginx 80）是别人维护的 staging 部署，直接借用会互相污染数据；
- 家目录 `initdb` 出来的私有集群完全隔离，不需要 root，删掉即可回滚（`rm -rf ~/pgdata`）。

---

## 3. 日常使用

### 3.1 启动隧道（每次开机/断线后）

在本地仓库根目录：

```powershell
./scripts/tunnel.ps1
```

窗口保持打开，浏览器访问 **http://127.0.0.1:5173** 即可。Ctrl+C 断开隧道（服务器上的服务不受影响）。

> 若本地 5173 被占用（常见于还开着 `npm run dev`），先关掉本地 dev server，或 `./scripts/tunnel.ps1 -Port 5174`，然后访问 5174。

### 3.2 服务器端服务

```bash
ssh jiyu
bash ~/projects/jimeet/scripts/remote/dev_status.sh   # 自检：端口、健康检查、版本
bash ~/projects/jimeet/scripts/remote/dev_down.sh     # 停 Django + Vite（数据库保留）
bash ~/projects/jimeet/scripts/remote/dev_up.sh       # 重新启动整套
tmux attach -t jimeet                                 # 看日志；Ctrl+b d 退出但不停止
```

- `api` 窗口：Django `runserver` 日志（接口报错看这里）
- `web` 窗口：Vite 日志（编译错误看这里）
- `shell` 窗口：服务器上的 bash，可直接跑 `manage.py`

服务器重启后 tmux 不会自动恢复，重新执行 `dev_up.sh` 即可（私有 PostgreSQL 也会被重新拉起）。

### 3.3 测试账号

| 邮箱 | 密码 | 身份 |
| --- | --- | --- |
| 2150001@tongji.edu.cn | `Jimeet#Dev2026` | 业务管理员（可发布/审核公告、治理） |
| 2150002@tongji.edu.cn | `Jimeet#Dev2026` | 普通学生 |

这两个账号是开发身份（`/auth/dev-login` 创建后初始化密码），**没有经过同济邮箱验证**，只用于本机联调。
注册流程依赖阿里云 DirectMail 发信，当前 `backend/.env` 的 SMTP 字段为空，点「发送验证码」会返回 503——这是预期行为。

### 3.4 填写发信账号（只有账号持有人本人操作）

**填在哪里：服务器上的 `~/projects/jimeet/backend/.env`**，只涉及三个变量：

| 变量 | 内容 |
| --- | --- |
| `JIMEET_SMTP_USER` | 已启用的 DirectMail 发信地址（完整邮箱） |
| `JIMEET_SMTP_FROM` | 与上一项**完全相同**的地址，否则阿里云拒发 |
| `JIMEET_SMTP_PASSWORD` | 该地址的 **SMTP 专用密码**（不是登录密码） |

`JIMEET_SMTP_HOST=smtpdm.aliyun.com`、`PORT=465`、`USE_SSL=1` 已经配好，不用动。

> ⚠️ 不要填到仓库根目录的 `.env`。那个文件是前端代理目标（`DEV_API_TARGET`），**已被 git 跟踪**，写进去就会进仓库。
> 只有 `backend/.env` 被 `.gitignore` 忽略，权限 0600，是本项目唯一允许存密钥的位置。

**推荐做法：用脚本填，输入不回显、不进 shell 历史、不打印、不落日志。**

```bash
ssh jiyu
bash ~/projects/jimeet/scripts/remote/set_smtp.sh
```

脚本会依次提示「发信账号 → 发件地址（回车复用）→ SMTP 专用密码（不回显）」，然后：

1. 原子地改写 `backend/.env` 中这三行（其余内容不动），权限固定 600；
2. 校验 `backend/.env` 确实被 `.gitignore` 忽略；
3. 自动重启 `api` 窗口，跑 `manage.py check_registration_mail` 验连接与认证；
4. 输出只显示打码后的账号和密码长度，**不显示明文**。

成功的标志是最后出现 `验证码 SMTP 正常：最近 15 分钟，已完成 0 次，失败 0 次`（尚未发过信，所以是 0）。
之后用你的同济邮箱在页面上走一次「注册 → 获取验证码」即可真实验证投递。

**手工填写（不想用脚本时）**：

```bash
ssh jiyu
nano ~/projects/jimeet/backend/.env      # 只改那三行，保存退出
chmod 600 ~/projects/jimeet/backend/.env
bash ~/projects/jimeet/scripts/remote/dev_down.sh && bash ~/projects/jimeet/scripts/remote/dev_up.sh
```

**绝对不要做的事**：

- 不要把口令写进任何被 git 跟踪的文件，不要 `git add -f`，不要提交后 push；
- 不要在命令行里 `export JIMEET_SMTP_PASSWORD=...`（会留在 shell 历史与进程列表里），也不要用 `psql`/`curl -u` 之类显式带密码；
- 不要贴到群聊、issue、截图或发给任何人（包括 AI 助手）——配置只需要写进这台服务器的这个文件，别人不需要知道；
- 不要复用到正式部署：正式环境的口令由部署负责人单独管理（见 `backend/deploy/README.md`）。

**轮换/改错**：直接重跑 `set_smtp.sh` 覆盖即可，脚本是幂等的。
**排错**：`check_registration_mail` 报「验证码发信配置不完整」说明 `USER`/`FROM` 为空或 HMAC 密钥不足 32 字符；报「验证码 SMTP 不可用」多为密码填成了登录密码、或账号未在 DirectMail 验证。服务器到 `smtpdm.aliyun.com:465` 的连通性已验证通过。

---

## 4. 怎么改代码（两种方式，选一种即可）

### 方式 A：本地编辑 + 同步到服务器（保持你现在的习惯）

```powershell
# 1. 本地正常改，改完提交
git add -A; git commit -m "feat: ..."

# 2. 同步（脚本会提示未提交的文件不会被带走）
./scripts/sync-to-server.ps1
```

- 前端改动：Vite 在服务器上监听到文件变化，浏览器自动热更新，**无需重启**。
- 后端改动：`runserver` 会自己 reload；若没生效，`tmux attach -t jimeet` 到 `api` 窗口 `Ctrl+C` 后重跑上面的启动命令。
- `migrate`、`seed_tags` 等仍是改完代码后在 `shell` 窗口执行。

### 方式 B：直接在服务器上编辑（VS Code Remote-SSH，最省事）

1. VS Code 安装扩展 **Remote - SSH**；
2. `F1` → `Remote-SSH: Connect to Host` → 选 `jiyu`；
3. 打开文件夹 `/home/guyi3818/projects/jimeet`，之后的编辑、终端、调试都在服务器上；
4. 保存即生效，不需要同步脚本，也不依赖你本地那份代码。

> 两种方式不要同时用，否则本地和服务器会各有一份“最新代码”，很容易互相覆盖。团队协作建议统一用方式 B，只把本地仓库当作个人查看/备份。

---

## 5. 常用命令

```bash
# 都先 ssh jiyu，然后在 ~/projects/jimeet/backend 下，注意先加载环境变量
cd ~/projects/jimeet/backend
set -a; . ./.env; set +a

.venv/bin/python manage.py migrate            # 拉取含新迁移的代码后
.venv/bin/python manage.py migrate --check    # 确认无待执行迁移
.venv/bin/python manage.py seed_tags
.venv/bin/python manage.py grant_admin --email 2150002@tongji.edu.cn
.venv/bin/python manage.py init_password --email 学号@tongji.edu.cn   # 交互输入新密码

# 数据库连接（私有集群）
psql -h 127.0.0.1 -p 55432 -U jimeet -d jimeet        # 口令在 ~/.pgpass_jimeet

# 备份 / 迁移到另一台机器
pg_dump -h 127.0.0.1 -p 55432 -U jimeet -Fc jimeet > ~/jimeet-$(date +%F).dump
```

---

## 6. 常见问题

| 现象 | 原因与处理 |
| --- | --- |
| 浏览器打不开 127.0.0.1:5173 | 隧道断了。重开 `./scripts/tunnel.ps1`；确认窗口没关 |
| 页面能开，接口 502/500 | 服务器上 Django 挂了。`ssh jiyu` 后跑 `dev_status.sh`，看 `tmux attach -t jimeet` 的 `api` 窗口 |
| 本地 5173 端口被占用 | 关掉本地 `npm run dev`，或换本地端口 `./scripts/tunnel.ps1 -Port 5174` |
| 热更新不生效 | 确认地址是 `127.0.0.1:5173` 或 `localhost:5173`；浏览器控制台看 `@vite/client` 是否连上 WebSocket |
| 注册发码 503 | SMTP 未配置，按 3.4 填 `backend/.env`；不影响已有账号密码登录 |
| 服务器重启后全挂 | tmux 不随重启恢复，执行 `dev_up.sh` |
| `permission denied (publickey)` | 本地密钥不是 `~/.ssh/jiyu_ed25519`，或 `~/.ssh/config` 的 `Host jiyu` 被改过 |
| 想彻底清空重来 | 停服务后 `rm -rf ~/pgdata && ./scripts/remote/dev_up.sh` 前需重新 `initdb`（见脚本头部）；改动代码则 `git reset --hard` |

---

## 7. 安全边界

- 8000 / 5173 / 55432 **全部只监听 127.0.0.1**，公网和同机其他用户都扫不到；没有改动任何防火墙或安全组。
- `backend/.env` 与 `~/.pgpass_jimeet` 权限 0600，`backend/.env` 已在 `.gitignore` 中，不会进仓库。
- 不要为了“让组员直接访问”把 5173 改成 `0.0.0.0` 或在安全组放行；要共享就各自建隧道（见第 8 节）。
- 这台机器上 `/srv/jimeet-staging`、`/srv/jiMeet`、80/18081 端口属于其他人，本方案完全不触碰。
- 私有库是**开发库**，随时可删；不要把这里的口令、密钥复用到正式部署。
