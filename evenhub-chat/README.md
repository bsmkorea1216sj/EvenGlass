# PersonaLens G2 v0.2.0 (Even Hub mini app)

Hold the ring (or a temple) and speak; release to send. The glasses microphone audio is
transcribed by Gemini (key stored only on the phone), sent to the PersonaLens server
(prepared interview answers first, then Gemini/Claude), and the answer stays on the G2
until the next question. Swipe up/down to page through long answers. A tap also works as
start/stop if the host does not send long-press events. The phone screen shows the
conversation log, a text box to ask without voice, and a phone-mic button.

Settings (phone only, localStorage): server URL, server token (same as the Even AI token),
Gemini API key. No keys are in the code or the repo.

Build: `npm install && npm run build` (vite, base `./`). Pack: `npm run pack`.
Test: host `dist/` over HTTPS, then `npx evenhub qr -u <url>` and scan it in the Even app
developer menu.

Not yet verified on hardware: PCM format (assumed 16 kHz, 16-bit mono), long-press events
from the R1 ring, and how long the host keeps the mini app in the foreground.
