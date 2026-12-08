#!/usr/bin/env bash
# 在远端开发机启动整套服务：私有 PostgreSQL -> Django(8000) -> Vite(5173)。
# 三个进程都只监听 127.0.0.1，只能经 SSH 隧道访问，不对公网暴露。
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
PGBIN="${PGBIN:-/usr/lib/postgresql/15/bin}"
PGDATA="${PGDATA:-$HOME/pgdata}"
SESSION="${JIMEET_TMUX:-jimeet}"

if [ ! -f "$ROOT/backend/.env" ]; then
  echo "缺少 $ROOT/backend/.env，请先按 docs/remote-dev.md 生成配置" >&2
  exit 1
fi

# 1) 私有 PostgreSQL 集群（家目录，端口 55432）
if ! "$PGBIN/pg_ctl" -D "$PGDATA" status >/dev/null 2>&1; then
  echo "启动私有 PostgreSQL：$PGDATA"
  "$PGBIN/pg_ctl" -D "$PGDATA" -l "$PGDATA/server.log" -w -t 30 start >/dev/null
fi
"$PGBIN/pg_isready" -h 127.0.0.1 -p 55432 >/dev/null

if tmux has-session -t "$SESSION" 2>/dev/null; then
  echo "tmux 会话 $SESSION 已存在；如需重启请先执行 dev_down.sh" >&2
  exit 1
fi

# 2) Django 开发服务器
tmux new-session -d -s "$SESSION" -n api -c "$ROOT/backend" \
  "set -a; . ./.env; set +a; exec .venv/bin/python manage.py runserver 127.0.0.1:8000"

# 3) Vite 开发服务器（HMR 也走同一条隧道）
tmux new-window -t "$SESSION" -n web -c "$ROOT" \
  "exec ./node_modules/.bin/vite --host 127.0.0.1 --port 5173 --strictPort"

# 4) 备用 shell 窗口，方便在远端执行 manage.py 命令
tmux new-window -t "$SESSION" -n shell -c "$ROOT/backend" \
  "exec bash -l"

echo
echo "已启动。查看日志：tmux attach -t $SESSION （Ctrl+b d 退出，不会停服务）"
echo "本机浏览器访问前，请先在本地运行 scripts/tunnel.ps1"
