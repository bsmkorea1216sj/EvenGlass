# Home laptop one-time setup: installs Python package, creates config.json, registers auto-start at logon.
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
if (-not (Get-Command python -ErrorAction SilentlyContinue)) { winget install -e --id Python.Python.3.12 --accept-source-agreements --accept-package-agreements; Write-Host '파이썬 설치 완료. PowerShell 창을 닫고 다시 열어 이 스크립트를 한 번 더 실행하세요.'; exit }
python -m pip install --upgrade tapo
$cfg = Join-Path $here 'config.json'
Get-ScheduledTask -TaskName 'PersonaLens Tapo Bridge' -ErrorAction SilentlyContinue | Stop-ScheduledTask -ErrorAction SilentlyContinue
$ask = $true
if (Test-Path $cfg) { $a = Read-Host '이미 입력한 정보가 있어요. 다시 입력하려면 y, 그대로 쓰려면 그냥 엔터'; if ($a -ne 'y') { $ask = $false } }
if ($ask) {
  $tok  = Read-Host '안경 토큰(G2 토큰)'
  $mail = Read-Host 'Tapo 앱 로그인 이메일'
  $pwS  = Read-Host 'Tapo 앱 비밀번호' -AsSecureString
  $pw   = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($pwS))
  @{ server='https://personalens-claude.bsmkorea1216.workers.dev'; g2_token=$tok; tapo_email=$mail; tapo_password=$pw; broadcast='255.255.255.255'; interval_sec=2 } | ConvertTo-Json | Set-Content -Path $cfg -Encoding utf8
}
$py = (Get-Command pythonw -ErrorAction SilentlyContinue).Source; if (-not $py) { $py = (Get-Command python).Source }
# Tailscale Funnel: lets the glasses server reach this laptop directly (no polling).
$ts = 'C:\Program Files\Tailscale\tailscale.exe'
if (-not (Test-Path $ts)) { Write-Host 'Tailscale 설치 중...'; winget install -e --id Tailscale.Tailscale --accept-source-agreements --accept-package-agreements; Start-Sleep 5 }
if (Test-Path $ts) {
  Write-Host 'Tailscale 로그인: 브라우저가 열리면 로그인하세요 (이미 로그인돼 있으면 그냥 넘어가요).'
  & $ts up
  Write-Host 'Funnel 켜는 중... 링크가 나오면 그 링크를 열어 "허용"을 누른 뒤, 이 창에서 엔터.'
  & $ts funnel --bg 8765
  Write-Host ('Funnel 상태: ' + ((& $ts funnel status) -join ' '))
} else { Write-Host 'Tailscale 설치 실패. https://tailscale.com/download 에서 직접 설치 후 다시 실행하세요.' }
& (Get-Command python).Source "$here\tapo_bridge.py" --check
$act = New-ScheduledTaskAction -Execute $py -Argument "`"$here\tapo_bridge.py`"" -WorkingDirectory $here
$trg = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
$set = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -RestartCount 99 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero)
$prn = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive -RunLevel Limited
try {
  Register-ScheduledTask -TaskName 'PersonaLens Tapo Bridge' -Action $act -Trigger $trg -Settings $set -Principal $prn -Force -ErrorAction Stop | Out-Null
  Start-ScheduledTask -TaskName 'PersonaLens Tapo Bridge' -ErrorAction Stop
  Write-Host '자동 실행 등록: 작업 스케줄러'
} catch {
  # No admin rights needed: use the Startup folder instead.
  $startup = [Environment]::GetFolderPath('Startup')
  "@start `"`" `"$py`" `"$here\tapo_bridge.py`"" | Set-Content -Path (Join-Path $startup 'PersonaLensTapo.cmd') -Encoding Default
  Start-Process -FilePath $py -ArgumentList "`"$here\tapo_bridge.py`"" -WorkingDirectory $here -WindowStyle Hidden
  Write-Host '자동 실행 등록: 시작프로그램 폴더 (관리자 권한 없이)'
}
# Show the bridge in a visible window so its status can be seen (and read out) right away.
Get-ScheduledTask -TaskName 'PersonaLens Tapo Bridge' -ErrorAction SilentlyContinue | Stop-ScheduledTask -ErrorAction SilentlyContinue
Get-CimInstance Win32_Process -Filter "Name like 'python%'" | Where-Object { $_.CommandLine -like '*tapo_bridge.py*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
Start-Process -FilePath 'cmd.exe' -ArgumentList "/k title PersonaLens Tapo && cd /d `"$here`" && python tapo_bridge.py" -WorkingDirectory $here
Write-Host ''
Write-Host '새 까만 창 "PersonaLens Tapo"가 열렸어요. 그 창은 끄지 말고 열어 두세요. 그 창에 found: 줄이 나와요.'
