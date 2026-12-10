@echo off
REM Open the SSH tunnel only. Wrapper to bypass execution policy.
REM Usage: scripts\tunnel.cmd [ -Port 5174 ]
setlocal
set "PS=powershell"
where pwsh >nul 2>nul && set "PS=pwsh"
%PS% -NoProfile -ExecutionPolicy Bypass -File "%~dp0tunnel.ps1" %*
exit /b %ERRORLEVEL%
