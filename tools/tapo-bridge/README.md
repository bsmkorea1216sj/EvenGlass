# Tapo 플러그 브리지 (집 노트북용)

안경에서 "플러그 켜 줘 / 플러그 꺼 줘 / 플러그 상태"라고 말하면 집 노트북이 Tapo P100을 켜고 끕니다.

- 집 노트북은 플러그와 **같은 와이파이**에 있어야 하고, 켜져 있어야 합니다(절전 끄기).
- 설치: PowerShell에서
  `cd $HOME; git clone -b feat/claude-bridge https://github.com/bsmkorea1216sj/EvenGlass.git; cd EvenGlass\tools\tapo-bridge; powershell -ExecutionPolicy Bypass -File .\install.ps1`
- 물어보는 것: 안경 토큰, Tapo 이메일·비밀번호, 플러그 IP. 값은 이 노트북의 `config.json`에만 저장됩니다(GitHub에 올리지 않음).
- 플러그 IP 찾기: Tapo 앱 → 플러그 → 톱니바퀴 → 기기 정보 → IP 주소. 공유기에서 이 IP를 고정해 두면 좋습니다.
- 반응 시간: 보통 2~5초.
