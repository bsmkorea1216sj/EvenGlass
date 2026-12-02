# Even Terminal 호스트 연동 — G2 번역·영어 예상답변 프로젝트

## 확인된 공식 기능
Even Terminal은 노트북의 로컬 HTTP 서버(기본 3456)를 Even App과 연결하고, Claude Code/Codex 등 개발 에이전트의 화면·입력을 G2와 연동한다. **이 기능은 EvenGlass의 영어 음성→한글 번역→영어 예상답변 표시를 자동 제공하지 않는다.** 해당 기능은 기존 `autotranslate/` 및 `evenhub-chat/` Even Hub SDK 기반으로 별도 구현해야 한다.

공식 문서: https://www.npmjs.com/package/@evenrealities/even-terminal

## Windows PowerShell — 호스트 설치 및 점검
```powershell
node --version
npm install -g @evenrealities/even-terminal@latest
even-terminal --version
even-terminal
```
최신 버전은 Node.js 22.19+ 권장/요구. 초기 설정 마법사에서 호스트를 설정하고 Even App에서 QR을 스캔한다. **토큰은 채팅, 캡처, GitHub, Slack에 공유하지 않는다.**

다른 PowerShell 창에서, 호스트 상태 확인:
```powershell
$env:ET_HOST = "http://127.0.0.1:3456"
node even-terminal/health-check.mjs
```
휴대폰 화면에 표시된 LAN IP는 현재 노트북 네트워크에 따라 달라진다. 화면 예시 `172.30.1.1:3456`을 다른 PC에 하드코딩하지 않는다. 필요하면 `ET_HOST`만 로컬에서 변경한다.

인증된 공급자 목록도 확인하려면 PowerShell에서 **로컬로만** 토큰을 입력한다:
```powershell
$env:ET_TOKEN = Read-Host "Even Terminal pairing token"
node even-terminal/health-check.mjs
Remove-Item Env:ET_TOKEN
```
위 점검 스크립트는 /health 및 /api/providers 읽기 전용이며 **AI에게 질문을 보내거나 요금을 발생시키지 않는다**. /health 성공은 G2 표시 성공을 뜻하지 않는다.

## 사용자 개인자료
- 대화와 자료에 있는 개인 이력·강의·논문 정보는 본인이 확인한 카드로만 사용.
- ChatGPT 공유 링크는 읽기 가능 여부를 먼저 확인; 읽지 못하면 해당 내용은 근거 자료로 사용하지 않는다.
- `autotranslate`의 `PersonalFolder.kt`에서 휴대폰 로컬 폴더를 연결해 자료를 읽는다.
- API 모델에 보내는 개인자료는 최소화하며 사용자가 승인한 데이터만 전송한다.
- G2에 표시할 영어 답변은 개인 근거 카드 ID 검증 후 출력한다. 없으면 '근거 확인 필요'로 처리한다.

## 후속 개발
1. Even Terminal 호스트 접속 및 G2 연결 실기기 확인
2. 기존 Android `autotranslate` 결과를 Even Hub mini app으로 전달하는 인증된 로컬 브리지 설계
3. Even Hub SDK `textContainerUpgrade`로 영문 원문/한국어 뜻/영어 예상답변 ①② 표시
4. 개인정보 유출·연결 중단·재시도·오디오 동의·중복 호출 테스트
5. Android APK와 Even Hub EHPK 각각 빌드/실기기 검증

**Even Terminal API의 개발 에이전트 세션에 개인 면접 정보를 프롬프트로 보내는 방식은 기본값으로 사용하지 않는다.** 비용·프라이버시·기능 목적이 다르기 때문이다.
