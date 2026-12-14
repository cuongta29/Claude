@echo off
rem Shows the bot's log live. Close this window to stop watching; the bot keeps running.
if not exist "%~dp0logs\telegram.log" (echo No log yet. & pause & exit /b)
powershell -NoProfile -Command "Get-Content -Path '%~dp0logs\telegram.log' -Tail 50 -Wait"
