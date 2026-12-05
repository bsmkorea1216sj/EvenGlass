# 작업 기록 — 2026-12-05 Even AI · 클라우드 전환

## 오늘 결과 요약
- **Even AI 답변 형식 변경 (배포 완료, Cloudflare 버전 2d5d57f5)**
  - 모든 질문을 4줄로 표시: `Q:` 짧은 영어 질문(8단어 이내) / `한:` 번역 / `A:` 예상 답변(15단어 이내 한 문장) / `한:` 해설
  - 개인 질문(you/your, 교수님, 경력, 연구, 강점, 프로젝트 등) → 이력 지식베이스(KV `en`, 프롬프트 캐싱) 참고
  - 일반 질문 → 지식베이스·프로필 없이 Claude가 바로 답변 (비용 절감)
  - 기본 모델 claude-haiku-5-5 (`CHEAP_MODEL`, 개인 질문만 상위 모델은 `EN_MODEL`)
  - 같은 질문은 KV에 30일 저장 → 재질문 시 Claude 호출 없음(0원)
  - 읽기 간격: 앞 답변 글자 수 × 45ms(최소 3초, 최대 15초) 동안 다음 답 보류. 질문 앞에 "다음"/"next"면 즉시 표시
  - 한 화면(스크롤 없음)에 맞추도록 줄 길이 제한. 글자 크기·화면 폭은 Even 앱이 결정(변경 불가)
- **AWS Lightsail 서버 생성**: `even-claude-cloud`, 서울(ap-northeast-2a), Ubuntu 24.04, 2GB, 월 $12, IP 43.203.203.125
  - Node 22, Claude Code, Even Terminal 설치 완료 (node-pty 빌드용 build-essential 추가)
  - root 액세스 키는 사용하지 않음 → 삭제 권장
- **AWS에서 Cloudflare 직접 배포 스크립트 작성**: `tools/cloud-claude/cf-deploy-setup.sh` → 이후 `deploy-bridge` 한 줄로 배포

## 구조
```
안경(G2) → 폰 Even 앱(Even AI 에이전트) → Cloudflare Worker personalens-claude → Claude API
                                       └ "1. ~"/"목록" → ET_URL(Even Terminal, 현재 노트북 → AWS로 전환 예정)
```

## 비용
| 항목 | 월 비용 |
|---|---|
| Cloudflare Workers/KV (무료: 요청 10만/일, KV 쓰기 1천/일) | 0원 |
| GitHub, Tailscale | 0원 |
| AWS Lightsail 2GB | 약 $12 |
| Claude API | 사용량만큼 (Haiku + 답변 재사용으로 최소화) |
| GitHub Codespaces | 상시 서버 불가(유휴 시 종료) → 미사용 |

## 남은 작업
1. Cloudflare API 토큰 생성("Edit Cloudflare Workers" 템플릿) — 사용자
2. AWS SSH에서 `cf-deploy-setup.sh` 실행 후 토큰 입력 — 사용자
3. AWS에서 `sudo tailscale up --hostname even-claude-cloud`, `claude` 로그인, Funnel — 사용자
4. Cloudflare `ET_URL`/`ET_TOKEN`을 AWS 서버로 변경 → 노트북 없이 "1. ~" 동작 확인
5. AWS root 액세스 키 삭제

## 관련 커밋 (branch feat/claude-bridge)
- 9d5c854 비용 절감(개인/일반 분리, Haiku, 30일 캐시)
- 910cbf8 AWS 설치 스크립트 build-essential 추가
- Q/한/A/한 형식 + 읽기 간격, 한 화면 레이아웃, worker.min.js
- e22e75e AWS → Cloudflare 직접 배포(cf-deploy-setup.sh)

## 2026-12-05 late / 12-06 — answers, cost, G2 mini app
- Bridge: model for answers about the wearer = Sonnet on first ask, then cached; "다시" auto-regenerate removed (wrong answers are fixed by editing KV directly, no API cost).
- Prompt: answer the exact topic asked (business -> company career); wearer is a professor candidate (why-join = university).
- KV `faq`: 51 prepared professor-interview cards (personal data, kept out of the repo). Keyword match serves a card with no model call; card stored under a content-hashed `fq:` key so edits show immediately despite KV's 60 s read cache. `lastcard` (echo guard, 10 min) must be cleared after editing a card that was just shown.
- Deployed versions: 71be666c, f5fba500, 104f28cd, db610512, 429d7cde, bb5dafac (current).
- PersonaLens G2 0.2.0 (evenhub-chat/): Even Hub mini app — hold ring/temple to ask (glasses mic PCM -> Gemini transcript -> bridge), answer stays until next question, swipe paging, phone log + text/phone-mic input. Keys stored only on the phone.
- Hosted for QR testing at https://bsmkorea1216sj.github.io/EvenGlass/g2app/ (main, g2app/). Not yet verified on hardware: PCM format (assumed 16 kHz s16 mono), ring long-press events.
