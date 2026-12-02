# EvenGlass G2 0.2.0

스마트폰의 EvenGlass 자동번역에서 영어 원문, 한국어 번역, 개인자료 기반 영어 예상답변 2개를 복사합니다. Even Realities 앱에서 EvenGlass G2를 열고 각 칸에 붙여넣은 뒤 **G2에 표시**를 누릅니다. 입력은 이 화면의 메모리에서만 처리하며, 생성·번역과 근거 확인은 기존 Android 앱에서 수행합니다.

개발용 패키지는 이 폴더에서 `npm ci`, `npm test`, `npm run pack`으로 만듭니다. 대상 Even Realities 앱은 2.2.10 이상입니다.

Even Hub에 처음 등록할 때는 `npx evenhub create G2Chat.ehpk --name "EvenGlass G2" --tagline "Korean translation and English replies" --icon public/icon.png`을 사용합니다. 이미 등록된 앱이라면 `npx evenhub upload G2Chat.ehpk -m "Bilingual display"`로 빌드를 올리고 `npx evenhub update --icon public/icon.png`으로 목록 아이콘을 설정합니다. 등록된 비공개 빌드는 스마트폰 Even Realities 앱의 **Me → Apps → Private builds**에서 확인합니다.

G2 실기기에서 기본 전송을 점검하려면 **기존 AI 작업 공간과 전송 시험**을 열고 **자동 갱신 시험 시작**을 누릅니다. 안경에서 영문과 한글이 번갈아 표시되는지 확인한 다음 시험을 정지하고, 번역과 답변 두 개를 한 화면에 전송해 확인합니다. 로컬 개발 서버를 스마트폰으로 열려면 [공식 QR 테스트 절차](https://hub.evenrealities.com/docs/cli/project)를 따릅니다.
