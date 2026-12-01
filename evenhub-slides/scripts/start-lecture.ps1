# 강의 시작: PC 서버 실행 + QR 표시 (이 창을 닫으면 서버가 꺼집니다)
. "$PSScriptRoot\common.ps1"
Ensure-Deps
$ip = Get-LanIp
$url = "http://${ip}:$Port"

Step "PC 서버 주소: $url"
$app = Get-Content app.json -Raw | ConvertFrom-Json
$wl = @($app.permissions | Where-Object name -eq 'network' | ForEach-Object { $_.whitelist })
if ($wl -notcontains $url) {
  Write-Host "주의: 설치형 앱은 $($wl -join ', ') 로 배포되어 있습니다. IP가 바뀌었으니 '설치형 배포'를 다시 실행하거나, 폰 앱 설정의 'PC 서버 주소'에 $url 을 입력하세요." -ForegroundColor Yellow
}

Step 'QR 코드 (개발 모드: Even 앱 > 개발자 도구 > QR 스캔)'
npx evenhub qr --url $url -e -s 8 | Out-Host

Step '서버 실행 중 — 강의가 끝나면 이 창을 닫으세요'
npm run dev
