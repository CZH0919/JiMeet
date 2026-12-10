# 把本地改动同步到服务器上的仓库副本（服务器只用于运行，不做提交）。
# 顶层做法：本地 git 打包 -> scp -> 服务器 fetch + 硬重置到该提交。
# 前置条件：本地改动已经 commit（脚本会提示未提交文件）。
# 用法：.\scripts\sync-to-server.ps1
param(
    [string]$HostAlias = 'jiyu',
    [string]$Branch = 'main'
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$dirty = git status --porcelain
if ($dirty) {
    Write-Host "以下改动尚未提交，不会被同步：" -ForegroundColor Yellow
    $dirty | ForEach-Object { Write-Host "  $_" }
    $answer = Read-Host "仍要继续同步已提交的 $Branch 吗？(y/N)"
    if ($answer -ne 'y') { exit 1 }
}

New-Item -ItemType Directory -Force .tmp | Out-Null
git bundle create .tmp/sync.bundle $Branch 2>&1 | Select-Object -Last 1 | Out-Host
scp -q .tmp/sync.bundle "${HostAlias}:/tmp/sync.bundle"

ssh $HostAlias @'
git -C "$HOME/projects/jimeet" config core.fileMode false
git -C "$HOME/projects/jimeet" fetch -q /tmp/sync.bundle main
git -C "$HOME/projects/jimeet" reset --hard -q FETCH_HEAD
chmod +x "$HOME/projects/jimeet"/scripts/remote/*.sh
git -C "$HOME/projects/jimeet" log --oneline -1
cd "$HOME/projects/jimeet/backend" || exit 0
if [ -f .env ]; then
  set -a; . ./.env; set +a
  if ! .venv/bin/python manage.py migrate --check >/dev/null 2>&1; then
    echo "检测到待执行迁移，正在应用 ..."
    .venv/bin/python manage.py migrate --noinput | tail -3
  fi
fi
'@

Write-Host "同步完成。前端改动 Vite 会自动热更新，后端 runserver 一般也会自己 reload。" -ForegroundColor Cyan
Write-Host "若后端改动没生效，在服务器整套重启（约 5 秒）：" -ForegroundColor Cyan
@"
  ssh $HostAlias 'bash ~/projects/jimeet/scripts/remote/dev_down.sh; bash ~/projects/jimeet/scripts/remote/dev_up.sh'
"@ | Write-Host
Write-Host "数据库迁移已在上一步自动检查并应用；如需手动执行，见 docs/remote-dev.md 第 5 节" -ForegroundColor DarkGray
