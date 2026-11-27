# Plan v1.17: register the bounded coordinator as a Windows Scheduled Task (the project's existing scheduling tool;
# "MindBot Deep Dream" used it on 11-17). One tick every 30 min from now until 2026-11-29 08:30Z (v1.18: the sky stage's own window; launch <= 2 h after v1.15 closes + <= 10 h of runs); the script itself
# refuses work at/after 22:00Z and checkpoints. Runs as the logged-on user (no stored password); a missed tick runs when
# the machine wakes (StartWhenAvailable); never two at once (IgnoreNew + the script's own lock).
#   powershell -ExecutionPolicy Bypass -File register-task.ps1            register (or replace) the task
#   powershell -ExecutionPolicy Bypass -File register-task.ps1 -Remove    unregister it (rollback)
param([switch]$Remove)
$name = 'MindBot v117 Coordinator'
if ($Remove) { Unregister-ScheduledTask -TaskName $name -Confirm:$false; "removed $name"; return }
$root = 'C:\Users\hrisch\Documents\minecraft-mind'
$node = (Get-Command node).Source
$action = New-ScheduledTaskAction -Execute $node -Argument "`"$root\analysis\plan-v1\v117\coordinator.js`" tick" -WorkingDirectory $root
$start = (Get-Date).AddMinutes(2)
$endUtc = [DateTime]::Parse('2026-11-29T08:30:00Z').ToUniversalTime()
$trigger = New-ScheduledTaskTrigger -Once -At $start -RepetitionInterval (New-TimeSpan -Minutes 30) -RepetitionDuration ($endUtc.ToLocalTime() - $start)
$trigger.EndBoundary = $endUtc.ToLocalTime().ToString('s')
$settings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 4) -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Settings $settings -Description 'Plan v1.17 bounded coordinator (analysis/plan-v1/v117/README.md). Expires 2026-11-28 22:00Z.' -Force | Out-Null
Get-ScheduledTask -TaskName $name | Select-Object TaskName, State
Get-ScheduledTaskInfo -TaskName $name | Select-Object NextRunTime
