#!/usr/bin/env bash
# 停止 Django 与 Vite（tmux 会话）。默认保留 PostgreSQL，避免反复初始化。
# 用法：dev_down.sh [--with-db]
set -euo pipefail

PGBIN="${PGBIN:-/usr/lib/postgresql/15/bin}"
PGDATA="${PGDATA:-$HOME/pgdata}"
SESSION="${JIMEET_TMUX:-jimeet}"

if tmux has-session -t "$SESSION" 2>/dev/null; then
  tmux kill-session -t "$SESSION"
  echo "已停止 tmux 会话 $SESSION（Django / Vite）"
else
  echo "tmux 会话 $SESSION 不存在"
fi

if [ "${1:-}" = "--with-db" ]; then
  if "$PGBIN/pg_ctl" -D "$PGDATA" status >/dev/null 2>&1; then
    "$PGBIN/pg_ctl" -D "$PGDATA" -m fast -w stop >/dev/null
    echo "已停止私有 PostgreSQL"
  fi
fi
