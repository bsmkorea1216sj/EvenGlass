// PersonaLens G2 0.2.0 — Even Hub mini app.
// Hold the ring (or temple) -> glasses mic records -> release -> Gemini transcribes ->
// PersonaLens server answers (prepared answers first, then Gemini/Claude) -> card stays on G2
// until the next question. Swipe up/down pages through long answers.
import {
  waitForEvenAppBridge, TextContainerProperty, CreateStartUpPageContainer,
  TextContainerUpgrade, AudioInputSource, OsEventTypeList,
} from '@evenrealities/even_hub_sdk';

const $ = id => document.getElementById(id);
const statusEl = $('status'), logEl = $('log');
const IDLE = 'PersonaLens\n링을 길게 누르고 질문하세요.';
const PAGE_CHARS = 200, SAMPLE_RATE = 16000;

// ---------- settings (stored on this phone only) ----------
const store = {
  get(k, d = '') { try { return localStorage.getItem('pl.' + k) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('pl.' + k, v); } catch {} },
};
for (const k of ['server', 'token', 'gkey']) { const v = store.get(k); if (v) $(k).value = v; }
$('save').onclick = () => { for (const k of ['server', 'token', 'gkey']) store.set(k, $(k).value.trim()); setStatus('설정 저장됨'); };
const cfg = () => ({ server: $('server').value.trim().replace(/\/+$/, ''), token: $('token').value.trim(), gkey: $('gkey').value.trim() });
function setStatus(s) { statusEl.textContent = s; }

// ---------- glasses display: one in-flight update, latest text wins ----------
let bridge = null, ready = false, busy = false, want = IDLE, shown = '';
async function flush() {
  if (!ready || busy || want === shown) return;
  busy = true; const s = want;
  try { if (await bridge.textContainerUpgrade(new TextContainerUpgrade({ containerID: 1, containerName: 'main', content: s }))) shown = s; }
  catch (e) { setStatus('안경 표시 오류: ' + e); }
  finally { busy = false; }
}
setInterval(flush, 250);
const show = s => { want = s || ' '; flush(); };

// ---------- paging ----------
let pages = [IDLE], page = 0;
function paginate(text) {
  const out = []; let cur = '';
  for (const line of String(text).split('\n')) {
    for (const part of line.match(new RegExp('.{1,' + PAGE_CHARS + '}(\\s|$)|.{1,' + PAGE_CHARS + '}', 'g')) || ['']) {
      if ((cur + '\n' + part).length > PAGE_CHARS && cur) { out.push(cur); cur = part; }
      else cur = cur ? cur + '\n' + part : part;
    }
  }
  if (cur) out.push(cur);
  return out.length ? out : [' '];
}
function render() { show(pages.length > 1 ? pages[page] + `\n— ${page + 1}/${pages.length} ▲▼` : pages[page]); }
function display(text) { pages = paginate(text); page = 0; render(); }

// ---------- conversation log on the phone ----------
function logTurn(q, a) {
  const d = document.createElement('div');
  d.innerHTML = '<div class="q"></div><div class="a"></div>';
  d.firstChild.textContent = 'Q: ' + q; d.lastChild.textContent = a;
  logEl.prepend(d);
}

// ---------- fetch with timeout ----------
async function tfetch(url, opt, ms = 20000) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
  try { return await fetch(url, { ...opt, signal: ac.signal }); }
  catch (e) { throw new Error(e.name === 'AbortError' ? '시간 초과(' + ms / 1000 + '초)' : String(e.message || e)); }
  finally { clearTimeout(t); }
}

// ---------- audio capture ----------
let recording = false, chunks = [], recStart = 0, lastRelease = 0;
async function startRec(source = AudioInputSource.Glasses) {
  if (recording || !ready) return;
  chunks = []; recording = true; recStart = Date.now();
  show('● 듣는 중…\n말을 마치면 손을 떼세요.');
  try {
    const ok = await bridge.audioControl(true, source);
    if (!ok) { recording = false; display('마이크를 켜지 못했어요.\n다시 눌러 주세요.'); }
  } catch (e) { recording = false; display('마이크 오류: ' + e); }
}
async function stopRec() {
  if (!recording) return;
  recording = false; lastRelease = Date.now();
  Promise.resolve().then(() => bridge.audioControl(false)).catch(() => {});
  const pcm = concat(chunks), frames = chunks.length; chunks = [];
  setStatus(`녹음 ${frames}조각, ${pcm.length}바이트 (약 ${(pcm.length / SAMPLE_RATE / 2).toFixed(1)}초)`);
  if (pcm.length < SAMPLE_RATE * 2 * 0.4) { display('너무 짧아요.\n링을 누른 채로 말해 주세요.'); return; }
  show('… 인식 중');
  let q = '';
  try { q = await transcribe(pcm); } catch (e) { setStatus('음성 인식 실패: ' + e.message); display('음성 인식 실패\n' + String(e.message || e).slice(0, 80)); return; }
  setStatus('인식 결과: ' + q);
  if (!q) { display('말소리를 못 알아들었어요.\n다시 해 주세요.'); return; }
  await ask(q);
}
function concat(list) {
  const n = list.reduce((s, c) => s + c.length, 0), out = new Uint8Array(n); let o = 0;
  for (const c of list) { out.set(c, o); o += c.length; }
  return out;
}
function wav(pcm) {
  const b = new ArrayBuffer(44 + pcm.length), v = new DataView(b), w = (o, s) => [...s].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + pcm.length, true); w(8, 'WAVE'); w(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, SAMPLE_RATE, true); v.setUint32(28, SAMPLE_RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  w(36, 'data'); v.setUint32(40, pcm.length, true); new Uint8Array(b, 44).set(pcm);
  return new Uint8Array(b);
}
function b64(bytes) { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); }
async function transcribe(pcm) {
  const { gkey } = cfg();
  if (!gkey) throw new Error('설정에 Gemini 키가 없어요');
  const r = await tfetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-lite-latest:generateContent', {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': gkey },
    body: JSON.stringify({ contents: [{ parts: [
      { inline_data: { mime_type: 'audio/wav', data: b64(wav(pcm)) } },
      { text: 'Transcribe this speech exactly, in its original language (English or Korean). Output only the transcript. If there is no speech, output nothing.' },
    ] }], generationConfig: { temperature: 0, thinkingConfig: { thinkingBudget: 0 } } }),
  });
  if (!r.ok) throw new Error('Gemini ' + r.status + ' ' + (await r.text().catch(() => '')).slice(0, 120));
  const d = await r.json();
  return ((d.candidates || [])[0]?.content?.parts || []).map(p => p.text || '').join('').trim();
}

// ---------- ask the PersonaLens server ----------
async function ask(q) {
  const { server, token } = cfg();
  if (!token) { display('설정에 서버 토큰을 넣어 주세요.'); return; }
  show('Q: ' + q.slice(0, 120) + '\n… 답변 준비 중');
  try {
    const r = await tfetch(server + '/v1/chat/completions', {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token },
      body: JSON.stringify({ model: 'personalens', stream: false, messages: [{ role: 'user', content: q }] }),
    });
    const d = await r.json().catch(() => ({}));
    const a = d.choices?.[0]?.message?.content || d.error?.message || ('서버 오류 ' + r.status);
    display(a); logTurn(q, a); setStatus('답변 표시됨 — 다음 질문 전까지 유지');
  } catch (e) { setStatus('서버 연결 실패: ' + e.message); display('서버 연결 실패\n' + String(e.message || e).slice(0, 80)); }
}

// ---------- phone controls ----------
$('send').onclick = () => { const q = $('ask').value.trim(); if (q) { $('ask').value = ''; ask(q); } };
$('mic').onclick = async () => {
  if (recording) { $('mic').textContent = '폰에서 녹음 시작'; await stopRec(); }
  else { $('mic').textContent = '녹음 끝내고 보내기'; await startRec(AudioInputSource.Phone); }
};

// ---------- glasses events ----------
function onEvent(ev) {
  if (ev.audioEvent) { if (recording && ev.audioEvent.audioPcm) chunks.push(ev.audioEvent.audioPcm); return; }
  const e = ev.sysEvent ?? ev.textEvent ?? ev.listEvent;
  if (!e) return;
  const t = OsEventTypeList.fromJson(e.eventType) ?? OsEventTypeList.CLICK_EVENT;
  switch (t) {
    case OsEventTypeList.LONG_PRESS_EVENT: startRec(); break;
    case OsEventTypeList.LONG_PRESS_RELEASE_EVENT: stopRec(); break;
    case OsEventTypeList.CLICK_EVENT:
      // Fallback push-to-talk for hosts without long-press: tap to start, tap to send.
      if (Date.now() - lastRelease < 800) break;
      recording ? stopRec() : startRec();
      break;
    case OsEventTypeList.SCROLL_TOP_EVENT: if (page > 0) { page--; render(); } break;
    case OsEventTypeList.SCROLL_BOTTOM_EVENT: if (page < pages.length - 1) { page++; render(); } break;
    case OsEventTypeList.FOREGROUND_ENTER_EVENT: shown = ''; render(); break;
    default: break; // double tap / exit are handled by the Even app
  }
}

// ---------- start ----------
(async () => {
const watchdog = setTimeout(() => setStatus('브리지 응답 없음 — Even 앱 안에서 열었는지 확인하세요.'), 12000);
try {
  bridge = await waitForEvenAppBridge(); clearTimeout(watchdog);
  const res = await bridge.createStartUpPageContainer(new CreateStartUpPageContainer({
    containerTotalNum: 1,
    textObject: [new TextContainerProperty({ xPosition: 0, yPosition: 0, width: 576, height: 288, borderWidth: 0, borderColor: 5, paddingLength: 6, containerID: 1, containerName: 'main', content: IDLE, isEventCapture: 1 })],
  }));
  if (res !== 0) throw new Error('초기 화면 오류 코드 ' + res);
  ready = true; shown = IDLE;
  bridge.onEvenHubEvent(onEvent);
  setStatus(cfg().token && cfg().gkey ? '준비됨 — 링을 길게 눌러 질문하세요.' : '설정에서 서버 토큰과 Gemini 키를 넣어 주세요.');
} catch (e) { clearTimeout(watchdog); setStatus(String(e) + ' — Even 앱에서 다시 실행하세요.'); }
})();
