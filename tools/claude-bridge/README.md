# PersonaLens Claude bridge (Even AI → Claude)

Even app "에이전트 추가" sends OpenAI-style requests. Calling api.anthropic.com directly fails (Even sends a non-Claude model name / app shows only "network error"). This Cloudflare Worker accepts the Even request, swaps in a Claude model, and returns an OpenAI-style answer (normal or streaming).

Setup (phone browser is fine): see the steps in the 2026-12-05 chat; summary:
1. dash.cloudflare.com → Workers & Pages → Create → Worker → name `personalens-claude` → Deploy.
2. Edit code → replace everything with `worker.js` → Deploy.
3. Settings → Variables and Secrets: `ANTHROPIC_API_KEY` (Secret, new Console key `sk-ant-api03-…`), `G2_TOKEN` (Secret, your own password). Optional `MODEL` (`claude-haiku-5-5` is cheaper).
4. Even app: URL `https://personalens-claude.<subdomain>.workers.dev/v1/chat/completions`, token = G2_TOKEN.
5. If it still fails: open `https://personalens-claude.<subdomain>.workers.dev/debug?token=<G2_TOKEN>` — shows the last request and any Claude error.
