# 노트북에 로그인할 때마다 감시 프로그램이 자동으로 켜지게 등록합니다 (한 번만 실행).
$script = Join-Path $PSScriptRoot 'watch.ps1'
$action  = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Minimized -File `"$script`""
$trigger = New-ScheduledTaskTrigger -AtLogOn
Register-ScheduledTask -TaskName 'PersonaLens Glasses Watcher' -Action $action -Trigger $trigger -Description 'G2 안경 작업 요청 감시' -Force | Out-Null
Start-ScheduledTask -TaskName 'PersonaLens Glasses Watcher'
Write-Host '등록 완료: 로그인할 때마다 자동 실행되고, 지금도 실행했습니다.'
