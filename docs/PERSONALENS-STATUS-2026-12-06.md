# PersonaLens — status and next steps (2026-12-06)

Summary of the 2026-12-05/06 session, written so the work can be picked up and extended later.
No keys, tokens or personal resume data are stored in this repo.

## 1. What runs today

```
G2 glasses (mic) ──► Even app ──► Even AI (custom agent) ──► Cloudflare Worker "personalens-claude"
                                                         │
                     Even Hub mini app "PersonaLens G2" ─┘  (alternative front end, same server)
```

**Worker (tools/claude-bridge/worker.js), live version 133d5fc1**

| Question | Path | Cost |
|---|---|---|
| English, matches a prepared interview card (KV `faq`, 52 cards) | card served from KV, no model call | 0 |
| English, asked before | cached answer (KV `c5:<sha1>`, 1 year) | 0 |
| English, new | Claude Haiku (`claude-haiku-5-5`) with the knowledge base (KV `en`), 4-line [Q]/[A] card, then cached | ~1 won |
| Korean, about the wearer | Claude Haiku, Korean answer | small |
| Korean, general | Gemini `gemini-flash-lite-latest` (falls back to Claude) | very small |

Card format (fits one G2 screen):
```
[Q] <short English question>
[Q] <Korean>
[A] <English answer, ≤20 words>
[A] <Korean>
```

Behaviour rules in the prompts:
- Wearer is a **university professor candidate**: "why join our company" is answered as "why join our university".
- Answer the exact topic asked (business/company questions → CEO/industry career, not teaching).
- Never invent research, projects, papers, companies or numbers that are not in the knowledge base.
- Smart-glasses use for English conversation is **not** mentioned in hobby/personal-project answers (wearer's wish).

Matching of prepared cards (`faq`):
- Keyword overlap; a card is used only if ≥50% of the question's keywords match and the card score ≥0.65.
- Near (not exact) match: the card's [Q] line is replaced with the question actually asked.
- Served under a content-hashed key `fq:<hash>` so edited cards show immediately (KV read cache is ~60 s).

Echo guard: the last card is kept in KV `lastcard` for 10 minutes; a repeat of the same question (or the wearer reading [A] aloud) shows the same card. **After editing a card that was just shown, delete `lastcard`.**

Fixing a wrong answer: edit the card in KV `faq` (or delete/edit the `c5:` entry) from the Cloudflare dashboard — no API cost. The old "다시" auto-regenerate was removed on purpose.

**Even Hub mini app (evenhub-chat/, PersonaLens G2 0.2.x)**
- Hold ring/temple → glasses mic PCM → Gemini transcript → worker → card stays on G2 until the next question; long answers page with swipe.
- Hosted for QR testing at `https://bsmkorea1216sj.github.io/EvenGlass/g2app/?v=6` (main branch, `g2app/`). Bump `?v=` when re-scanning (Pages caches ~10 min).
- Settings on the phone only: server URL, server token (G2_TOKEN), Gemini key.
- Measured: Even AI path is ~1–2 s faster (the Even app does speech-to-text locally); the mini app transcribes more accurately (Even AI heard "hobby" as "habit").
- Decision for now: **use Even AI with auto-close timeout 30 s** for daily use; keep the mini app for later.

## 2. Cost guards (set 2026-12-06)
- Gemini: monthly spend limit ₩10,000 on both projects (AICHat, AIEdu); prepaid credit, auto top-up off.
- Claude API: organization monthly limit US$7 (~₩10,000), email alert at US$5.
- Claude secret `ANTHROPIC_API_KEY` is now set on the worker (Even AI can use the G2_TOKEN instead of the raw API key).
- To do: move `GEMINI_API_KEY` from a plain variable to a Secret in the worker settings.

## 3. Ideas to develop next
1. **More prepared cards** (fastest and free): conflicts with colleagues, absent students, motivation in hard courses, balance of research and teaching, major/Ph.D., failure story (only with facts the wearer supplies).
2. **Semantic matching** for `faq` (embeddings, e.g. Workers AI) instead of keywords, so paraphrases match without false hits.
3. **Korean Q line on near matches**: translate the actually-asked question cheaply (or cache translations) instead of dropping it.
4. **Mini app**: on-device/streaming speech recognition to close the speed gap; keep "answer stays until next question".
5. **Research track** (from the wearer's plan): glasses-edge RAG architecture for unskilled/foreign workers — on-device speech, multi-LLM routing by latency/cost, secure device–cloud protocol, knowledge schema; turn the measured latency/cost/accuracy logs from this project into an SCIE paper.
6. Move worker deploys off the dashboard editor (wrangler from AWS or GitHub Actions with a scoped Cloudflare token).

## 4. Deploy history (this session)
71be666c → f5fba500 → 104f28cd → db610512 → 429d7cde (faq cards) → bb5dafac (fq: keys) → 121b6408 → 58687ae1 (flash-lite) → f3c8670f (Haiku first answers) → d417e92b (stricter match) → **133d5fc1** (asked question shown on near matches).

## 2026-12-06 오후: 학교별 카드 + 한국어 질문 (배포 821ed448)
- 한국어 질문도 준비된 카드와 매칭: 카드 변형어에 한국어 키워드(조사 뺀 어간)를 넣고, 조각이 모두 질문에 들어 있으면 일치, 글자 수가 가장 긴 변형이 이김.
- 한국어로 매칭되면 화면은 2줄: `[Q] 실제 질문` / `[A] 한국어 답`. 매칭 안 되면 Claude가 면접 답변 형식(2줄)으로 생성.
- KV `school`: 지원 학교·직위 요약(영문). 개인 질문에 답할 때 시스템 프롬프트에 붙여 그 학교가 듣고 싶은 방향으로 답하게 함.
- 한국어 캐시는 `k6:` 접두사(예전 한국어 답과 형식이 달라 분리).
- 학교 전환 방법(로컬, 개인 데이터라 저장소에 올리지 않음): `/home/claude/faq/school_<학교>.py` 작성 → `python3 build.py <학교>` → `faq_build.json`을 KV `faq`에, 학교 요약을 KV `school`에 붙여 넣기.
- 현재 설정: 한성대 IT공과대학 컴퓨터공학부 웹공학트랙, 교육전담 교수 (카드 59개).
- 업로드 요령: 큰 값은 Google Docs에 올린 뒤 문서에서 Ctrl+A·Ctrl+C → KV 편집창 Ctrl+V. 워커 코드는 GitHub raw에서 받아 페이지 버튼으로 클립보드 복사 → 편집기 Ctrl+A·Ctrl+V → Deploy.

## 2026-12-07: 실시간 질문 → Gemini + 구글 검색 (배포 2603b032)
- 날씨·기온·미세먼지·주가·코스피·나스닥·환율·뉴스·실시간·"제미나이/구글" 등이 들어간 질문은 Gemini(flash-lite)에 google_search 도구를 켜서 답함. 저장(캐시) 안 함. 지역이 없으면 부천 기준.
- 한성대 카드 수정: 웹공학(에이전틱 AI 파이프라인), 비전공생, AI 시대 웹 개발자(과도기), RISE(3개 과제별 장문), 5년 목표(1·2/3·4/5년차 로드맵). 카드 본문에 `~` 금지(줄 구분자).
- 한국어 변형어 추가: "5년", "라이즈 사업", "지역혁신" 등.
