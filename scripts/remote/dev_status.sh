#!/usr/bin/env bash
# 远端开发环境自检：数据库、端口、Django 健康检查、Vite 首页。
set -uo pipefail

PGBIN="${PGBIN:-/usr/lib/postgresql/15/bin}"
PGDATA="${PGDATA:-$HOME/pgdata}"
SESSION="${JIMEET_TMUX:-jimeet}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"

echo "== tmux =="
tmux list-windows -t "$SESSION" 2>/dev/null || echo "会话 $SESSION 未运行"

echo "== PostgreSQL (55432) =="
"$PGBIN/pg_ctl" -D "$PGDATA" status 2>/dev/null | head -1 || echo "未运行"
"$PGBIN/pg_isready" -h 127.0.0.1 -p 55432 || true

echo "== 监听端口 =="
ss -ltn 2>/dev/null | grep -E "Local|:(8000|5173|55432) " || echo "未监听"

echo "== Django /api/v1/healthz =="
curl -sS -m 5 http://127.0.0.1:8000/api/v1/healthz || echo "不可达"
echo
echo "== Vite / =="
curl -sS -m 5 -o /dev/null -w "HTTP %{http_code}\n" http://127.0.0.1:5173/ || echo "不可达"

echo "== 本地代码版本 =="
git -C "$ROOT" log --oneline -1
git -C "$ROOT" status --porcelain | head -5
