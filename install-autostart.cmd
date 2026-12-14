@echo off
rem Makes the Telegram bot start hidden in the background when you sign in to Windows.
set "STARTUP=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"
del "%STARTUP%\AI Council Telegram.cmd" 2>nul
> "%STARTUP%\AI Council Telegram.vbs" (
  echo ' Starts the AI Council Telegram bot hidden. Created by install-autostart.cmd.
  echo CreateObject^("WScript.Shell"^).Run "wscript ""%~dp0scripts\start-hidden.vbs""", 0, False
)
echo Auto-start is on. The bot will run hidden in the background every time you sign in.
echo show-log.cmd shows what it is doing, stop-bot.cmd stops it, uninstall-autostart.cmd turns this off.
pause
