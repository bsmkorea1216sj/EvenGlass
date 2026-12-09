# 안경 작업 요청 감시 프로그램 (노트북)

안경에서 "작업 요청, ○○ 해 줘" → 서버가 GitHub 이슈로 등록(AI 호출 없음) → 이 프로그램이 1분마다 확인 →
새 작업이 있을 때만 Claude Code(구독 로그인)가 처리하고 이슈에 결과를 남기고 닫음.

- 확인만 하는 동안은 AI 사용량 0. 영상 작업(`for-chatgpt`)은 건드리지 않음.
- 처리 중인 이슈에는 `working` 라벨이 붙음. 로그: `%USERPROFILE%\glasses-work\watch.log`
- 노트북이 꺼져 있으면 클라우드 예약 작업(매시 17분)이 대신 처리.

## 설치 (한 번)
1. `winget install GitHub.cli` 후 `gh auth login` (GitHub 로그인)
2. Claude Code 설치·로그인: `npm i -g @anthropic-ai/claude-code` 후 `claude`
3. PowerShell에서 이 폴더로 가서 `powershell -ExecutionPolicy Bypass -File .\start-at-logon.ps1`

바로 한 번만 켜 보려면: `powershell -ExecutionPolicy Bypass -File .\watch.ps1`
