@echo off
rem Starts the Telegram bot in the background now (no window).
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\stop-bot.ps1" >nul
wscript "%~dp0scripts\start-hidden.vbs"
echo The bot is running in the background. Use show-log.cmd to watch it, stop-bot.cmd to stop it.
timeout /t 5 >nul
