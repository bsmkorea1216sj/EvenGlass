# G2 Chat Display v0.1.0
Official Even Hub SDK display-only prototype. No AI API, no transcript storage, no cloud server.
Node 22.13+; npm install; npm run dev. Use Even Hub CLI QR testing according to current official documentation: https://hub.evenrealities.com/docs/cli/index . Open in Even app developer center. Confirm G2 READY physically, then press demo on phone once. English/Korean messages cycle every three seconds without touching glasses. Stop demo to stop cycling. Type a sentence on phone to test text updates.
Startup result must be zero. Text upgrade result must be true; neither guarantees physical display. If blank, check bridge status and G2 connectivity, exit and relaunch mini app; rescan QR only if needed. No automatic page rebuild or automatic reconnection in this version. ChatGPT capture and background behavior are not implemented or verified. npm run pack creates a candidate EHPK if CLI and manifest validation succeed. Store registration is separate.
# EvenGlass G2 0.2.0

스마트폰의 EvenGlass 자동번역에서 영어 원문, 한국어 번역, 개인자료 기반 영어 예상답변 2개를 복사합니다. Even Realities 앱에서 EvenGlass G2를 열고 각 칸에 붙여넣은 뒤 **G2에 표시**를 누릅니다. 입력은 이 화면의 메모리에서만 처리하며, 생성·번역과 근거 확인은 기존 Android 앱에서 수행합니다.

개발용 패키지는 이 폴더에서 `npm ci`, `npm test`, `npm run pack`으로 만듭니다. 대상 Even Realities 앱은 2.2.10 이상입니다.

Even Hub에 처음 등록할 때는 `npx evenhub create G2Chat.ehpk --name "EvenGlass G2" --tagline "Korean translation and English replies" --icon public/icon.png`을 사용합니다. 이미 등록된 앱이라면 `npx evenhub upload G2Chat.ehpk -m "Bilingual display"`로 빌드를 올리고 `npx evenhub update --icon public/icon.png`으로 목록 아이콘을 설정합니다. 등록된 비공개 빌드는 스마트폰 Even Realities 앱의 **Me → Apps → Private builds**에서 확인합니다.

