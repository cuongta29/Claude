@echo off
rem Makes the Telegram bot start automatically (minimized) when you sign in to Windows.
set "STARTUP=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"
> "%STARTUP%\AI Council Telegram.cmd" echo @start "AI Council Telegram" /min "%~dp0scripts\run-telegram-forever.cmd"
echo Auto-start is on. The bot will start minimized every time you sign in to Windows.
echo To turn it off, run uninstall-autostart.cmd.
pause
