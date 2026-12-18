@echo off
REM Start the remote dev environment (tunnel + server check). Wrapper to bypass execution policy.
REM Usage: scripts\dev.cmd [ -Port 5174 ] [ -NoBrowser ]
setlocal
set "PS=powershell"
where pwsh >nul 2>nul && set "PS=pwsh"
%PS% -NoProfile -ExecutionPolicy Bypass -File "%~dp0dev.ps1" %*
exit /b %ERRORLEVEL%
