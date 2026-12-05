# 一条命令进入开发状态：确认服务器在跑 -> 本地建隧道 -> 打开浏览器。
# 用法：./scripts/dev.ps1              （默认 5173）
#       ./scripts/dev.ps1 -Port 5174    （本机 5173 被占用时换端口）
#       ./scripts/dev.ps1 -NoBrowser    （只建隧道）
# 运行期间本窗口就是隧道，按 Ctrl+C 结束（服务器上的服务不受影响）。
param(
    [int]$Port = 5173,
    [int]$RemotePort = 5173,
    [string]$HostAlias = 'jiyu',
    [switch]$NoBrowser
)

$ErrorActionPreference = 'Stop'
$url = "http://127.0.0.1:$Port"

function Test-RemoteStack {
    $raw = ssh $HostAlias "curl -s -m 4 -o /dev/null -w '%{http_code}' http://127.0.0.1:8000/api/v1/healthz; echo; curl -s -m 4 -o /dev/null -w '%{http_code}' http://127.0.0.1:5173/" 2>$null
    $codes = @($raw -split "`r?`n" | Where-Object { $_ -match '^\d{3}$' })
    return ($codes.Count -ge 2 -and $codes[0] -eq '200' -and $codes[1] -eq '200')
}

Write-Host "[1/3] 检查服务器上的 Django / Vite ..." -ForegroundColor Cyan
if (Test-RemoteStack) {
    Write-Host "      正常" -ForegroundColor Green
} else {
    Write-Host "      没在跑（或服务器重启过），正在拉起 ..." -ForegroundColor Yellow
    ssh $HostAlias 'if tmux has-session -t jimeet 2>/dev/null; then tmux kill-session -t jimeet; fi; bash "$HOME/projects/jimeet/scripts/remote/dev_up.sh"'
    $ok = $false
    for ($i = 0; $i -lt 40; $i++) {
        Start-Sleep -Milliseconds 500
        if (Test-RemoteStack) { $ok = $true; break }
    }
    if (-not $ok) { throw "服务器服务启动失败；ssh $HostAlias 后跑 bash ~/projects/jimeet/scripts/remote/dev_status.sh 看原因" }
    Write-Host "      已启动" -ForegroundColor Green
}

function Test-LocalPort {
    param([int]$P)
    try {
        $c = [System.Net.Sockets.TcpClient]::new()
        $c.Connect('127.0.0.1', $P)
        $ok = $c.Connected
        $c.Close()
        return $ok
    } catch { return $false }
}

Write-Host "[2/3] 检查本地 $Port 端口 ..." -ForegroundColor Cyan
if (Test-LocalPort $Port) {
    throw "本地 $Port 已被占用（多半是你自己的 npm run dev）。先关掉它，或改用 ./scripts/dev.ps1 -Port 5174"
}

Write-Host "[3/3] 建立隧道并打开 $url ..." -ForegroundColor Cyan
$job = Start-Job -ArgumentList $Port, $RemotePort, $HostAlias -ScriptBlock {
    param($p, $rp, $alias)
    ssh -N -o ExitOnForwardFailure=yes -o ServerAliveInterval=30 -o ServerAliveCountMax=3 -L "${p}:127.0.0.1:${rp}" $alias 2>&1
}

try {
    $up = $false
    for ($i = 0; $i -lt 40; $i++) {
        Start-Sleep -Milliseconds 400
        try {
            if ((Invoke-WebRequest "$url/api/v1/healthz" -TimeoutSec 2 -UseBasicParsing).StatusCode -eq 200) { $up = $true; break }
        } catch { }
        if ($job.State -ne 'Running') { break }
    }
    if (-not $up) {
        Receive-Job $job | Out-Host
        throw "隧道没起来，看上面的 ssh 报错"
    }
    if (-not $NoBrowser) { Start-Process $url | Out-Null }
    Write-Host ""
    Write-Host "就绪：$url （本窗口保持开启，Ctrl+C 断开隧道）" -ForegroundColor Green
    Write-Host "改了本地代码要先同步，否则服务器跑的是旧代码：" -ForegroundColor Yellow
    Write-Host "  git add -A; git commit -m '...'; ./scripts/sync-to-server.ps1"
    Write-Host "测试账号：2150001@tongji.edu.cn / 2150002@tongji.edu.cn（密码 Jimeet#Dev2026）"
    while ($true) {
        Start-Sleep -Seconds 5
        if ($job.State -ne 'Running') {
            Write-Host "隧道已退出：" -ForegroundColor Red
            Receive-Job $job | Out-Host
            break
        }
    }
} finally {
    Stop-Job $job -ErrorAction SilentlyContinue
    Remove-Job $job -Force -ErrorAction SilentlyContinue
}
