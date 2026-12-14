@echo off
rem Runs the Telegram bot and restarts it if it stops (for example when the
rem network isn't ready yet right after Windows starts).
title AI Council Telegram
cd /d "%~dp0.."
:loop
echo [%date% %time%] Starting AI Council Telegram bot...
node src\telegram.js
echo [%date% %time%] Bot stopped. Restarting in 15 seconds. Close this window to stop it.
timeout /t 15 /nobreak >nul
goto loop
