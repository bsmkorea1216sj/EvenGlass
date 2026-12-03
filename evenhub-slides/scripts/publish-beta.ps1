# 설치형 배포: 로그인 → 현재 PC 주소로 빌드 → EHPK → Even Hub 업로드 → 베타 채널 → 테스터 초대
. "$PSScriptRoot\common.ps1"
Ensure-Deps
$PkgId = 'kr.bsm.g2slides'
$ip = Get-LanIp
$url = "http://${ip}:$Port"

Step '1. Even Hub 로그인 확인'
npx evenhub self-check *> $null
if ($LASTEXITCODE -ne 0) {
  Write-Host 'Even 계정으로 로그인하세요 (이메일과 비밀번호는 직접 입력).' -ForegroundColor Yellow
  npx evenhub login
  if ($LASTEXITCODE -ne 0) { throw '로그인 실패' }
}
npx evenhub self-check | Out-Host

Step '2. 앱이 이미 등록되어 있는지 확인'
npx evenhub ls $PkgId *> $null
$exists = ($LASTEXITCODE -eq 0)

Step "3. PC 주소 $url 로 앱 설정 갱신"
$app = Get-Content app.json -Raw | ConvertFrom-Json
($app.permissions | Where-Object name -eq 'network').whitelist = @($url)
if ($exists) {
  $v = [version]$app.version
  $app.version = "$($v.Major).$($v.Minor).$($v.Build + 1)"   # 업로드마다 버전 증가
}
[IO.File]::WriteAllText((Join-Path $Root 'app.json'), ($app | ConvertTo-Json -Depth 10), (New-Object Text.UTF8Encoding $false))
Write-Host "버전 $($app.version)"

Step '4. 빌드 및 EHPK 패키징'
$env:VITE_SERVER = $url
npm run build | Out-Host
if ($LASTEXITCODE -ne 0) { throw '빌드 실패' }
npx evenhub pack app.json dist -o G2Slides.ehpk | Out-Host
if ($LASTEXITCODE -ne 0) { throw '패키징 실패' }

Step '5. Even Hub 업로드'
if ($exists) { npx evenhub upload G2Slides.ehpk -m "PC address $url" | Out-Host }
else { npx evenhub create G2Slides.ehpk --name 'G2 Lecture Slides' --tagline 'Lecture notes and slide control on G2' | Out-Host }
if ($LASTEXITCODE -ne 0) { throw '업로드 실패 (위 메시지 확인)' }

Step '6. 베타 채널에 올리기'
npx evenhub promote $app.version --to beta | Out-Host
if ($LASTEXITCODE -ne 0) { throw '베타 등록 실패 (위 메시지 확인)' }

Step '7. 베타 테스터 초대 (처음 한 번만)'
npx evenhub testers | Out-Host
$email = Read-Host '설치할 Even 계정 이메일 (이미 Active면 Enter로 건너뛰기)'
if ($email) { npx evenhub testers add $email | Out-Host }

Step '완료'
Write-Host '1) 초대 메일에서 수락 (처음 한 번만)'
Write-Host '2) 스마트폰 Even 앱에서 G2 Lecture Slides 설치'
Write-Host "3) 강의할 때는 '강의 시작'을 실행해 PC 서버($url)를 켜 두세요"
