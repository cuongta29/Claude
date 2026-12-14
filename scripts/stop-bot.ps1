# Stops the background Telegram bot (the restart loop and the node process).
$procs = Get-CimInstance Win32_Process | Where-Object {
  $_.CommandLine -like '*run-telegram-forever*' -or $_.CommandLine -like '*src\telegram.js*'
}
foreach ($p in $procs) { Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue }
Write-Host ("Stopped {0} process(es)." -f @($procs).Count)
