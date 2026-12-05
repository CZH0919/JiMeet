#!/usr/bin/env bash
# 交互式写入阿里云 DirectMail 发信配置（JIMEET_SMTP_USER / _FROM / _PASSWORD）。
# 密码输入不回显、不写入 shell 历史、不打印；只落到 backend/.env（.gitignore，0600）。
# 用法：bash ~/projects/jimeet/scripts/remote/set_smtp.sh [--no-restart]
set -euo pipefail

REPO="${JIMEET_REPO:-$HOME/projects/jimeet}"
ENVFILE="$REPO/backend/.env"
SESSION="${JIMEET_TMUX:-jimeet}"

[ -f "$ENVFILE" ] || { echo "找不到 $ENVFILE" >&2; exit 1; }

read_val () {  # $1=提示 $2=secret|plain；结果写到 stdout，提示写到 stderr
  local v=""
  while [ -z "$v" ]; do
    printf '%s' "$1" >&2
    if [ "$2" = secret ]; then IFS= read -rs v; echo >&2; else IFS= read -r v; fi
    [ -n "$v" ] || echo "  不能为空，请重试" >&2
  done
  printf '%s' "$v"
}

qq () { python3 -c 'import shlex,sys; print(shlex.quote(sys.argv[1]))' "$1"; }
mask () { local local_part="${1%%@*}" domain="${1#*@}"; if [ "$domain" = "$1" ]; then domain="?"; fi; printf '%s***@%s' "${local_part:0:2}" "$domain"; }

echo "填写阿里云邮件推送（DirectMail）发信账号。" >&2
echo "注意：账号与发件地址必须是同一个已验证地址，密码填「SMTP 专用密码」而不是登录密码。" >&2
echo >&2

SMTP_USER="$(read_val '发信账号（完整邮箱）: ' plain)"
printf '发件地址（与账号一致时直接回车）: ' >&2
IFS= read -r SMTP_FROM || true
[ -n "${SMTP_FROM:-}" ] || SMTP_FROM="$SMTP_USER"
SMTP_PASS="$(read_val 'SMTP 专用密码（不回显）: ' secret)"

if [ "$SMTP_USER" != "$SMTP_FROM" ]; then
  echo "警告：账号与发件地址不一致，DirectMail 会拒发。" >&2
fi

tmp="$(mktemp)"; chmod 600 "$tmp"
u=0; f=0; p=0
while IFS= read -r line || [ -n "$line" ]; do
  case "$line" in
    JIMEET_SMTP_USER=*)     line="JIMEET_SMTP_USER=$(qq "$SMTP_USER")";         u=1 ;;
    JIMEET_SMTP_FROM=*)     line="JIMEET_SMTP_FROM=$(qq "$SMTP_FROM")";         f=1 ;;
    JIMEET_SMTP_PASSWORD=*) line="JIMEET_SMTP_PASSWORD=$(qq "$SMTP_PASS")";     p=1 ;;
  esac
  printf '%s\n' "$line" >> "$tmp"
done < "$ENVFILE"
[ "$u" = 1 ] || printf 'JIMEET_SMTP_USER=%s\n' "$(qq "$SMTP_USER")" >> "$tmp"
[ "$f" = 1 ] || printf 'JIMEET_SMTP_FROM=%s\n' "$(qq "$SMTP_FROM")" >> "$tmp"
[ "$p" = 1 ] || printf 'JIMEET_SMTP_PASSWORD=%s\n' "$(qq "$SMTP_PASS")" >> "$tmp"
mv "$tmp" "$ENVFILE"
chmod 600 "$ENVFILE"
unset SMTP_PASS

echo >&2
echo "已写入 $ENVFILE（权限 0600）" >&2
echo "  账号：$(mask "$SMTP_USER")" >&2
if git -C "$REPO" check-ignore -q backend/.env; then
  echo "  backend/.env 已被 .gitignore 忽略 ✓（不会进仓库）" >&2
else
  echo "  警告：backend/.env 未被忽略，请检查 .gitignore！" >&2
fi

if [ "${1:-}" != "--no-restart" ]; then
  echo >&2
  echo "重启 Django 并检查 SMTP 连接/认证……" >&2
  tmux send-keys -t "$SESSION:api" C-c 2>/dev/null || true
  sleep 1
  tmux send-keys -t "$SESSION:api" \
    "set -a; . ./.env; set +a; .venv/bin/python manage.py runserver 127.0.0.1:8000" Enter
  for _ in $(seq 1 30); do
    if curl -sf -m 2 http://127.0.0.1:8000/api/v1/healthz >/dev/null 2>&1; then break; fi
    sleep 0.5
  done
  cd "$REPO/backend"
  set -a; . ./.env; set +a
  .venv/bin/python manage.py check_registration_mail || {
    echo "SMTP 检查未通过；看上面报错，常见原因：密码不是 SMTP 专用密码、账号未验证、发件地址与账号不一致。" >&2
    exit 1
  }
  echo >&2
  echo "下一步：浏览器打开 http://127.0.0.1:5173，用你的同济邮箱走一次「注册 → 获取验证码」。" >&2
fi
