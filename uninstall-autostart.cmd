@echo off
set "STARTUP=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"
del "%STARTUP%\AI Council Telegram.vbs" 2>nul
del "%STARTUP%\AI Council Telegram.cmd" 2>nul
echo Auto-start is off. Run stop-bot.cmd to stop the bot if it is still running.
pause
