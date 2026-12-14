@echo off
rem Stops the background Telegram bot. It starts again next time you sign in
rem to Windows unless you also run uninstall-autostart.cmd.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\stop-bot.ps1"
timeout /t 5 >nul
