# 로그인할 때 '강의 시작'(PC 서버 + QR)이 자동으로 켜지도록 등록 / 다시 실행하면 해제
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$Root = Split-Path $PSScriptRoot -Parent
$lnk = Join-Path ([Environment]::GetFolderPath('Startup')) 'G2 강의 서버.lnk'
if (Test-Path $lnk) {
  $a = Read-Host '이미 자동 시작으로 등록돼 있습니다. 해제할까요? (y/N)'
  if ($a -match '^[yY]') { Remove-Item $lnk; Write-Host '자동 시작을 해제했습니다.' }
  return
}
$sh = New-Object -ComObject WScript.Shell
$s = $sh.CreateShortcut($lnk)
$s.TargetPath = 'powershell.exe'
$s.Arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$PSScriptRoot\start-lecture.ps1`""
$s.WorkingDirectory = $Root
$s.WindowStyle = 7   # 최소화로 실행
$s.Save()
Write-Host '등록 완료: 다음 로그인부터 G2 강의 서버가 최소화 상태로 자동 실행됩니다.' -ForegroundColor Green
Write-Host "지금 바로 켜려면 '강의 시작.cmd'를 한 번 실행하세요. 해제하려면 이 파일을 다시 실행하세요."
