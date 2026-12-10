# Home laptop one-time setup: installs Python package, creates config.json, registers auto-start at logon.
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
if (-not (Get-Command python -ErrorAction SilentlyContinue)) { winget install -e --id Python.Python.3.12 --accept-source-agreements --accept-package-agreements; Write-Host '파이썬 설치 완료. PowerShell 창을 닫고 다시 열어 이 스크립트를 한 번 더 실행하세요.'; exit }
python -m pip install --upgrade tapo
$cfg = Join-Path $here 'config.json'
Get-ScheduledTask -TaskName 'PersonaLens Tapo Bridge' -ErrorAction SilentlyContinue | Stop-ScheduledTask -ErrorAction SilentlyContinue
if ($true) {  # always ask again so a wrong email/password can be fixed by re-running
  $tok  = Read-Host '안경 토큰(G2 토큰)'
  $mail = Read-Host 'Tapo 앱 로그인 이메일'
  $pwS  = Read-Host 'Tapo 앱 비밀번호' -AsSecureString
  $pw   = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($pwS))
  @{ server='https://personalens-claude.bsmkorea1216.workers.dev'; g2_token=$tok; tapo_email=$mail; tapo_password=$pw; broadcast='255.255.255.255'; interval_sec=2 } | ConvertTo-Json | Set-Content -Path $cfg -Encoding utf8
}
$py = (Get-Command pythonw -ErrorAction SilentlyContinue).Source; if (-not $py) { $py = (Get-Command python).Source }
$act = New-ScheduledTaskAction -Execute $py -Argument "`"$here\tapo_bridge.py`"" -WorkingDirectory $here
$trg = New-ScheduledTaskTrigger -AtLogOn
$set = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -RestartCount 99 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero)
Register-ScheduledTask -TaskName 'PersonaLens Tapo Bridge' -Action $act -Trigger $trg -Settings $set -Force | Out-Null
Start-ScheduledTask -TaskName 'PersonaLens Tapo Bridge'
Start-Sleep 8; Get-Content (Join-Path $here 'tapo.log') -Tail 5 -ErrorAction SilentlyContinue
Write-Host '설치 끝. 위에 found: 플러그 이름들이 보이면 성공. 안경에서 "TV 켜 줘", "다 꺼", "플러그 상태"라고 말해 보세요.'
