# 把本地改动同步到服务器上的仓库副本（服务器只用于运行，不做提交）。
# 顶层做法：本地 git 打包 -> scp -> 服务器 fetch + 硬重置到该提交。
# 前置条件：本地改动已经 commit（脚本会提示未提交文件）。
# 用法：./scripts/sync-to-server.ps1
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
'@

Write-Host "同步完成。前端改动 Vite 会自动热更新。" -ForegroundColor Cyan
Write-Host "后端 Python 改动若未生效，用下面的命令重启 api 窗口：" -ForegroundColor Cyan
@"
  ssh $HostAlias "tmux send-keys -t jimeet:api C-c; tmux send-keys -t jimeet:api 'set -a; . ./.env; set +a; .venv/bin/python manage.py runserver 127.0.0.1:8000' Enter"
"@ | Write-Host
