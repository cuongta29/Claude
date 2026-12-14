@echo off
rem Runs the Telegram bot and restarts it if it stops (for example when the
rem network isn't ready yet right after Windows starts). Output goes to
rem logs\telegram.log.
title AI Council Telegram
cd /d "%~dp0.."
if not exist logs mkdir logs
:loop
for %%F in (logs\telegram.log) do if %%~zF GTR 5000000 move /y logs\telegram.log logs\telegram.old.log >nul
echo [%date% %time%] Starting AI Council Telegram bot...>> logs\telegram.log
node src\telegram.js >> logs\telegram.log 2>&1
echo [%date% %time%] Bot stopped. Restarting in 15 seconds.>> logs\telegram.log
timeout /t 15 /nobreak >nul
goto loop
