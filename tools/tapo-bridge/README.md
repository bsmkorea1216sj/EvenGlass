# Tapo 플러그 브리지 (집 노트북용)

안경에서 "TV 켜 줘", "선풍기 꺼", "다 꺼", "플러그 상태"처럼 말하면 집 노트북이 Tapo 플러그(P100)를 켜고 끕니다. 이름은 Tapo 앱에 붙인 이름(TV, 부엌, 선풍기, 식탁, 책상, 청소기)을 그대로 씁니다.

- 집 노트북은 플러그와 **같은 와이파이**에 있어야 하고, 켜져 있어야 합니다(절전 끄기).
- 설치: PowerShell에서
  `cd $HOME; git clone -b feat/claude-bridge https://github.com/bsmkorea1216sj/EvenGlass.git; cd EvenGlass\tools\tapo-bridge; powershell -ExecutionPolicy Bypass -File .\install.ps1`
- 물어보는 것: 안경 토큰, Tapo 이메일·비밀번호. 플러그는 집 와이파이에서 자동으로 찾습니다. 값은 이 노트북의 `config.json`에만 저장됩니다(GitHub에 올리지 않음).
- Tapo 앱 → 나 → 서드파티 연동(Third-Party Compatibility)이 켜져 있어야 노트북에서 조작됩니다.
- 반응 시간: 보통 2~5초.
