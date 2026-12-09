@echo off
REM Sync committed main branch to the server copy. Wrapper to bypass execution policy.
REM Usage: scripts\sync.cmd
setlocal
set "PS=powershell"
where pwsh >nul 2>nul && set "PS=pwsh"
%PS% -NoProfile -ExecutionPolicy Bypass -File "%~dp0sync-to-server.ps1" %*
exit /b %ERRORLEVEL%
