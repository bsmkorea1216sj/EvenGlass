# Codex 인수인계 — G2 강의 슬라이드(evenhub-slides) · 2026-12-03

이 문서 하나만 읽고 이어서 작업할 수 있도록 정리했습니다. 작업 브랜치: `feat/evenhub-slides-drive-launcher` (기반: `fix/evenhub-chat-bridge-init`).

## 1. 한 줄 요약
Even Realities G2 안경에서 다음/이전 장 넘기기와 발표자 노트를 보며 강의하는 Even Hub 미니 앱. PC(Windows)에서 Vite 개발 서버가 중계 역할을 하고, 폰 Even 앱이 QR(개발 모드)로 접속한다.

```
G2 안경 ⇄ Even 앱(WebView, src/main.js) ⇄ Wi-Fi ⇄ PC 중계(vite.config.js 미들웨어, :5174) → PC 발표 화면(←/→ 키 전송)
```

## 2. 이번에 바뀐 것
| 영역 | 내용 | 파일 |
|---|---|---|
| G 드라이브에서 자료 고르기 | 노트북에 동기화된 `G:\내 드라이브`(Google Drive for desktop)를 재귀 탐색해 pptx 목록을 폰에 표시, 선택하면 바로 노트 추출. 5분 캐시, 서버 시작 시 미리 읽기. 경로 탈출 차단(`insideRoot`) | `evenhub-slides/vite.config.js` (`scanDrive`, `/api/drive/list`, `/api/deck/drivefile`) |
| 링크로 불러오기 | Google 드라이브/슬라이드 링크에서 ID 추출 → 공개 다운로드 3가지 URL 시도. **링크 공유가 꺼진 파일은 실패**하고 안내 문구 반환(API 키·OAuth 미사용 원칙) | `/api/deck/link`, `downloadPublic` |
| PC에서 발표 자료 열기 | 로컬 파일이면 기본 앱(PowerPoint), 링크면 기본 브라우저로 `explorer.exe`를 통해 연다 | `/api/open`, `openOnPc` |
| 폰 화면 | 링크 입력, G 드라이브 검색·목록·불러오기, PC에서 열기 버튼. 기존 pptx 업로드/노트 직접 입력은 접어 둠 | `evenhub-slides/index.html`, `src/main.js` |
| 자동 시작 | Windows 시작프로그램에 `start-lecture.ps1` 바로가기(최소화) 등록/해제 토글 | `evenhub-slides/scripts/install-autostart.ps1`, `자동 시작 등록.cmd` |
| 어느 노트북에서든 실행 | `launchers/`의 cmd를 G 드라이브 `앱개발\EvenGlass`에 두고, 옆의 `slides-src`(= evenhub-slides 소스, node_modules 제외)를 `%USERPROFILE%\Projects\EvenGlass\evenhub-slides`로 robocopy 후 첫 실행 시 `npm install` | `launchers/*.cmd`, `launchers/사용법.txt` |

## 3. 해결한 버그 — "EvenGlass project folder not found"
- 원인: 이전 런처가 프로젝트 위치를 `C:\Users\user\...`(원래 PC)로 가정. 다른 노트북의 사용자 폴더는 `C:\Users\bsmko`라서 프로젝트 자체가 없었음.
- 추가 원인 후보: UTF-8 한글이 섞인 줄을 cmd가 잘못 읽어 경로가 깨짐 → 런처는 **ASCII 전용**으로 작성.
- 해결: G 드라이브에 소스(`slides-src`)를 함께 두고 런처가 로컬로 동기화·설치. 2026-12-03 노트북(desktop-mq0tsf0, 사용자 bsmko)에서 `2. 강의 시작.cmd` 실행 → Vite ready, `http://172.30.1.1:5174` 확인.

## 4. 사용자 규칙(반드시 지킬 것)
- 사용자에게 전달하는 실행·설치 파일은 **`G:\내 드라이브\앱개발\EvenGlass`**에 둔다. (C 드라이브 경로는 찾기 어려워함)
- 기존 안드로이드 앱(`app/`, `autotranslate/`) 변경 금지, 승인 없는 유료 API 금지, EHPK보다 실기기 QR 테스트 우선, 기존 코드 재사용.
- `slides-src`를 갱신할 때는 `evenhub-slides`에서 node_modules·data·dist·ehpk를 빼고 복사.

## 5. 아직 확인 안 된 것 (다음 작업)
1. 실기기: Even 앱 Scan QR → 안경 표시, 탭(다음)/더블탭(이전)/스크롤(노트)/길게(타이머).
2. Windows에서 `/api/drive/list`가 실제 `G:\내 드라이브`를 읽는 시간(파일 수가 많음, depth 8, 최대 5000개). 느리면 `G2_DRIVE_ROOT`를 강의 폴더(예: `(G)Lesson`)로 좁히는 설정 UI 추가.
3. `/api/open` → PowerPoint 열림 확인, ←/→ 키 전송이 PowerPoint 발표 창에도 먹는지 확인.
4. 링크 방식: 샘플 파일(`1l9f5heytUDJL0H39MQ2nbxGtIv4KxoNA`)은 링크 공유가 꺼져 있어 실패하는 게 정상. 공유를 켤지 사용자 결정 대기.
5. 샘플 pptx(CD14-1, 59장)는 발표자 노트가 1장뿐 → 노트 없는 장은 본문을 표시. 노트 작성 지원(폰에서 편집 후 저장)은 이미 있음.
6. 설치형(EHPK)은 IP가 whitelist에 고정됨 → 노트북마다 `설치형 배포.cmd` 재실행 필요. 현재는 QR 방식 사용 중.

## 6. 로컬 검증 방법
```bash
cd evenhub-slides && npm ci && npm run build
G2_DRIVE_ROOT=/tmp/gd npx vite --port 5174   # /tmp/gd 아래에 pptx를 두고
curl "localhost:5174/api/drive/list?q=cd14"
curl -X POST localhost:5174/api/deck/drivefile -H 'Content-Type: application/json' -d '{"rel":"<위 결과의 rel>"}'
```
