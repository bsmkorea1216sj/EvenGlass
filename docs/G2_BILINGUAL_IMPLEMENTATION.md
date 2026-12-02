# Even G2 영어→한국어 + 개인 근거 영어 답변 2개

## 기존 코드 재사용
- Android: `autotranslate/` 0.6.0 (STT, translation, ReplyEngine, PersonaStore, PersonalFolder)
- G2: `evenhub-chat/` (Even Hub SDK `textContainerUpgrade` display-only prototype)
- 새 포맷터: `evenhub-chat/src/bilingual-display.js`, Node 기본 테스트 `node --test evenhub-chat/test/*.test.js`

## 안전한 데이터 흐름
1. Android가 영어 발화를 인식하고 한국어로 번역
2. PersonaStore가 로컬 개인정보 폴더의 근거 카드 검색
3. ReplyEngine은 근거 카드로 영어 답변 2개 생성. 개인 정보 관련 답변은 카드 ID를 필수로 첨부
4. G2 출력 전 `validateGroundedReplies` 검증. 근거 없는 경우에는 개인 경력/논문 관련 답변 대신 '자료 확인 필요' 안내
5. `formatBilingualG2`로 작은 디스플레이용 텍스트 구성
6. 공식 Even Hub SDK 브리지를 통해 안경 화면에 전송

## 현재 PR 범위
- 출력 포맷터와 근거 카드 ID 검증 및 단위 테스트만 추가
- Android↔Even Hub 전송 브리지, 앱 실행/QR 연결, G2 실제 출력은 아직 구현/검증되지 않음
- 현재 앱에서 생성된 답변에 evidence 필드가 실제 존재하는지 확인 후 매핑 필요
- 개인 자료/API 키/음성 원본을 GitHub, 공개 URL, 클라이언트 로그로 전송하지 말 것
- G2 mini app EHPK와 Android APK는 별도 배포물이며 하나의 APK만으로 G2 SDK 표시를 보장하지 않음

## 후속 수용 테스트
- 영문 질문 인식 및 한국어 번역
- 사용자 자료 기반 2개 영어 답변, 출처 ID 확인
- 근거 없을 때 허위 경력·논문 생성 차단
- G2 실제 안경에서 5줄 가독성 및 갱신 확인
- 음성 중복/오인식, 연결 끊김, 키 미설정 시 안전한 동작
- APK와 EHPK 빌드 성공, 서명 및 실기기 설치 테스트
