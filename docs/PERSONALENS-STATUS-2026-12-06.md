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
