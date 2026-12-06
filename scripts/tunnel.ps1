# 本地建立 SSH 隧道：把服务器 127.0.0.1:5173 映射到本地 5173。
# 用法：./scripts/tunnel.ps1            （默认本地 5173 -> 远端 5173）
#       ./scripts/tunnel.ps1 -Port 8080 （换个本地端口）
# 保持这个窗口开着；Ctrl+C 断开。断开后浏览器立即无法访问，服务器上的服务不受影响。
param(
    [int]$Port = 5173,
    [int]$RemotePort = 5173,
    [string]$HostAlias = 'jiyu'
)

Write-Host "隧道：http://127.0.0.1:$Port  ==>  $HostAlias 127.0.0.1:$RemotePort" -ForegroundColor Cyan
Write-Host "保持本窗口开启；按 Ctrl+C 断开。" -ForegroundColor DarkGray

ssh -N `
    -o ExitOnForwardFailure=yes `
    -o ServerAliveInterval=30 `
    -o ServerAliveCountMax=3 `
    -L "${Port}:127.0.0.1:${RemotePort}" `
    $HostAlias
