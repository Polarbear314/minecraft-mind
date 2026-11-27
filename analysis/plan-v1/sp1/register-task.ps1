# SP1 continuation: register "MindBot SP1" (Windows Scheduled Task, the project's existing scheduling tool).
# One tick every 30 min until 2026-12-01 12:00Z; sp1.js itself gates on the sky stage, the dream window and write.lock,
# keeps its own lock (never two at once) and records expiry. Runs as the logged-on user (no stored password).
#   powershell -ExecutionPolicy Bypass -File register-task.ps1            register (or replace)
#   powershell -ExecutionPolicy Bypass -File register-task.ps1 -Remove    unregister (rollback)
param([switch]$Remove)
$name = 'MindBot SP1'
if ($Remove) { Unregister-ScheduledTask -TaskName $name -Confirm:$false; "removed $name"; return }
$root = 'C:\Users\hrisch\Documents\minecraft-mind'
$node = (Get-Command node).Source
$action = New-ScheduledTaskAction -Execute $node -Argument "`"$root\analysis\plan-v1\sp1\sp1.js`" tick" -WorkingDirectory $root
$start = (Get-Date).AddMinutes(3)
$endUtc = [DateTime]::Parse('2026-12-01T12:00:00Z').ToUniversalTime()
$trigger = New-ScheduledTaskTrigger -Once -At $start -RepetitionInterval (New-TimeSpan -Minutes 30) -RepetitionDuration ($endUtc.ToLocalTime() - $start)
$trigger.EndBoundary = $endUtc.ToLocalTime().ToString('s')
$settings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 4) -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Settings $settings -Description 'SP1 single-Survival proof continuation (analysis/plan-v1/sp1/PROTOCOL-SP1.md). Expires 2026-12-01 12:00Z.' -Force | Out-Null
Get-ScheduledTask -TaskName $name | Select-Object TaskName, State
Get-ScheduledTaskInfo -TaskName $name | Select-Object NextRunTime
