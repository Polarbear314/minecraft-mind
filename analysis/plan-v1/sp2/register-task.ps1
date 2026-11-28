# SP2 continuation: Windows task "MindBot SP2" runs pipeline.js every 5 min until 2026-11-28 20:00Z
# (IgnoreNew + pipeline.lock = one worker; no shell; resumable; 4 h task limit > the longest stage).
#   powershell -ExecutionPolicy Bypass -File register-task.ps1            register (or replace)
#   powershell -ExecutionPolicy Bypass -File register-task.ps1 -Remove    unregister (rollback)
param([switch]$Remove)
$name = 'MindBot SP2'
if ($Remove) { Unregister-ScheduledTask -TaskName $name -Confirm:$false; "removed $name"; return }
$root = 'C:\Users\hrisch\Documents\minecraft-mind'
$node = (Get-Command node).Source
$action = New-ScheduledTaskAction -Execute $node -Argument "`"$root\analysis\plan-v1\sp2\pipeline.js`"" -WorkingDirectory "$root\analysis\plan-v1\sp2"
$start = (Get-Date).AddMinutes(1)
$endUtc = [DateTime]::Parse('2026-11-28T20:00:00Z').ToUniversalTime()
$trigger = New-ScheduledTaskTrigger -Once -At $start -RepetitionInterval (New-TimeSpan -Minutes 5) -RepetitionDuration ($endUtc.ToLocalTime() - $start)
$trigger.EndBoundary = $endUtc.ToLocalTime().ToString('s')
$settings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 4) -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Settings $settings -Description 'SP2 overnight engineering experiment pipeline (analysis/plan-v1/sp2/PROTOCOL-SP2.md).' -Force | Out-Null
Get-ScheduledTask -TaskName $name | Select-Object TaskName, State
