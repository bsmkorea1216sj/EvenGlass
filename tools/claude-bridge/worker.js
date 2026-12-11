// PersonaLens Claude bridge for the Even app "Add agent" screen (Even AI -> Claude).
// Cloudflare Worker. Accepts OpenAI-style POST /v1/chat/completions and forwards to the
// Anthropic Messages API. Any model name the Even app sends is replaced with MODEL.
//
// Secrets / variables (Cloudflare: Worker > Settings > Variables and Secrets):
//   ANTHROPIC_API_KEY  (secret)  Claude API key (optional if the Even app token itself is an sk-ant- key)
//   G2_TOKEN           (secret)  any password you choose; put the same value in the Even app "token"
//   MODEL              (optional) default claude-sonnet-5-5 (cheaper: claude-haiku-5-5)
//   MAX_TOKENS         (optional) default 600
//   ET_URL / ET_TOKEN  (optional, secret) laptop Even Terminal URL + token for "1. ..." session routing
//   PROFILE            (optional, secret) background about the user, prepended to every system prompt
//
// Even app values:  URL   = https://<worker-name>.<your-subdomain>.workers.dev/v1/chat/completions
//                   token = the G2_TOKEN value
// Troubleshooting:  open https://<worker-url>/debug?token=<G2_TOKEN> in a browser to see the last request.

let last = { note: 'no request yet' };
// English question -> two suggested English answers (user's voice, from PROFILE) + Korean translation.
function EN(b) { const u = (b.messages || []).filter(m => m.role === 'user').pop(); const c = u && u.content; const s = typeof c === 'string' ? c : Array.isArray(c) ? c.map(p => p.text || '').join(' ') : ''; // Count words, not letters: a mostly-English question with one Korean name ("I live in 부천") stays English.
  const ew = (s.match(/[A-Za-z]{2,}/g) || []).length, kw = (s.match(/[\uAC00-\uD7A3]+/g) || []).length;
  return ew >= 2 && ew >= kw; }
const ENP = 'The user message is an English question that someone just asked the glasses wearer (Kim Sung-Jin). Using his background above, write exactly two different short answers he could say back, in natural spoken English, first person, 1-2 sentences each. Plain text only, no markdown, exactly this format:\nA1: <English answer>\n\uD55C: <Korean translation>\nA2: <English answer>\n\uD55C: <Korean translation>';

// English answer mode: knowledge base from KV (binding KB, key "en"), prompt-cached so repeated questions are fast.
let KBC = null;
async function KBX(h, b, env, any) {
  if ((!any && !EN(b)) || !env.KB) return h;
  try { if (KBC === null) KBC = (await env.KB.get('en')) || ''; } catch { KBC = ''; }
  if (!KBC) return h;
  h.system = [{ type: 'text', text: KBC, cache_control: { type: 'ephemeral' } }, { type: 'text', text: h.system }];
    if (env.EN_MODEL) h.model = env.EN_MODEL;
  return h;
}

// Interview mode (every Even AI question except "1. ..." routing):
//   Q: short English question / 한: its Korean / A: predicted English answer / 한: its Korean.
// Cost saver: personal questions -> knowledge base (KV "en", prompt-cached); general questions -> no KB, no PROFILE.
// Cheap model by default (CHEAP_MODEL, default claude-haiku-5-5). Single-turn answers cached in KV for 30 days.
// Reading pace: a new answer is held until the previous one has had time to be read (PACE_MS_PER_CHAR, default 45 ms/char,
// minimum 3 s, capped by PACE_MAX_MS, default 15 s). Say "다음"/"next" before a question to skip the wait.
// Real-time questions (weather, stocks, news, or "ask Gemini/Google") go to Gemini with Google Search, never cached.
const LIVE = /날씨|기온|강수|미세먼지|일기예보|주가|주식|코스피|코스닥|나스닥|환율|뉴스|속보|실시간|제미나이|제미니|구글|검색해|\b(weather|forecast|google|gemini|stock price|exchange rate|latest news)\b/i;
const PERS = /당신|교수님|본인|김성진|경력|이력|학력|논문|연구|강의|경험|강점|약점|목표|계획|동기|지원|소개|프로젝트|내 |나의|저는|제 |하시|하실|기여|우리 학교|우리 대학|학과|학생|수업|교육|채용|면접|철학|과목/i;
const FMT = 'The answer is shown on small smart-glasses that fit about 6 short lines with no scrolling, so keep every line short. Output exactly 4 lines, plain text, no markdown, no blank lines, nothing else:\n[Q] <what was asked, as a short English question of at most 10 words>\n[Q] <Korean translation of that question>\n[A] <the answer he could say, in natural spoken English, one or two short sentences, at most 20 words>\n[A] <Korean translation of that answer>';
const GEN = 'You are answering through Even Realities G2 smart glasses. Reply in Korean, plain text (no markdown), 2-3 short sentences.';
const KOP = 'The user message is a Korean question that an interviewer just asked the glasses wearer, Kim Sung-Jin, in his university faculty interview. Using his background (and the target position, if given) above, write what he could say back: first person, natural spoken Korean, aimed at what the interviewer wants to hear. Use only facts in his background; never invent papers, projects or numbers. Output exactly 2 lines, plain text, no markdown:\n[Q] <question in Korean, at most 25 characters>\n[A] <answer, at most 2 short sentences, at most 70 characters>';
const QP = 'The user message is a question (English or Korean) that someone just asked the glasses wearer, Kim Sung-Jin. Using his background above, predict how he would answer, first person. He is applying for a university professor (faculty) position, not a company job: for why-join, motivation, goal or fit questions, treat "company" or "organization" as the university and answer as a professor candidate who brings real industry experience to students and research. Answer exactly the topic asked: for business, company, career-at-work or industry questions, use his company and industry career (CEO, broadcasting/telecom work), not teaching. Use only facts stated in his background; never invent research topics, projects, papers, companies or numbers that are not there. If the background does not cover it, give a short, honest, general answer. If the question is garbled or half-heard, answer the most likely interview question it stands for. Write a fresh, specific answer to this exact question; do not fall back on a stock line about cloud students or AWS/GCP unless that is what was asked. ' + FMT;
const QG = 'The user message is a question (English or Korean) that someone just asked the glasses wearer. Give an accurate, brief answer he could say. ' + FMT;
async function ckey(q) {
  const n = q.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const d = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(n));
  return 'c8:' + [...new Uint8Array(d)].map(x => x.toString(16).padStart(2, '0')).join('');
}
async function PLAN(h, b, env) {
  let q = h.messages[h.messages.length - 1].content;
  const redo = /^\s*(다시|again)(?![a-z])[\s.,:!]*/i.test(q);
  if (redo) { q = q.replace(/^\s*(다시|again)(?![a-z])[\s.,:!]*/i, '') || q; h.messages[h.messages.length - 1].content = q; }
  const skip = redo || /^\s*(다음|next)\s*[.,:!]?\s*/i.test(q);
  if (skip) { q = q.replace(/^\s*(다음|next)\s*[.,:!]?\s*/i, '') || q; h.messages[h.messages.length - 1].content = q; }
  const en = EN(b);
  // Prepared interview cards are checked first (below). Otherwise: questions about the wearer
  // (you/your, teaching, research, career…) go to Claude with his knowledge base; general
  // everyday questions (English or Korean) go to Gemini; real-time ones to Gemini + Google Search.
  const live = LIVE.test(q);
  const ENP = /\b(teach|teaching|research|university|college|department|students?|courses?|classes|career|experience|hire|hiring|join|papers?|projects?|strengths?|weakness|goals?|plans?|faculty|professor|interview)\b/i;
  // English: "you" alone no longer means an interview question ("how do you think about…" is general -> Gemini).
  // Interview only when it is about his work/background, or clearly addressed to him personally.
  const ENME = /\b(yourself|about you|your (background|experience|career|research|strengths?|weakness(es)?|goals?|plans?|motivation|ph\.?d|degree|major|work|job|company|role|teaching|students?|classes|courses?|papers?|projects?|vision|philosophy|style))\b|\bwhy (should we|do you want|did you|are you (here|applying|interested))\b|\bwhat (are you looking|can you (offer|bring|contribute)|do you do)\b|\bwhere (are you from|do you (live|work|teach))\b/i;
  const personal = !live && (en ? (ENP.test(q) || ENME.test(q)) : PERS.test(q));   // English question -> 4-line conversation card; Korean -> normal short AI answer
  const cheap = env.CHEAP_MODEL || 'claude-haiku-5-5';
  h.system = en ? (personal ? QP : QG) : (personal ? KOP : GEN);
  if (personal) h = await KBX(h, b, env, true);
  // Questions about the wearer: the first answer is written by the better model and saved;
  // the same (or a similar) question later reuses the saved answer for free.
  h.model = personal ? (env.EN_MODEL || env.FIRST_MODEL || 'claude-haiku-5-5') : cheap;
  h.max_tokens = 1200; // model may spend tokens before text; a small cap gave empty answers
  let key = (env.KB && h.messages.length === 1 && !live) ? await ckey(q) : null;
  if (key && !en) key = 'k6' + key.slice(2);
  // Target position (KV "school") so answers fit what this university wants to hear.
  if (personal && env.KB) try { const sc = await env.KB.get('school'); if (sc) { if (typeof h.system === 'string') h.system += '\n\nTarget position: ' + sc; else h.system.push({ type: 'text', text: 'Target position: ' + sc }); } } catch {}
  // Pre-written interview answers (KV "faq": [["variant|variant", "line~line~line~line"], ...]).
  // A close match is copied into this question's cache slot, so no model call is made.
  let fk = null; // card-specific key: a fresh key avoids KV's 60 s read cache serving an older answer
  if (key && env.KB) try {
    const FQ = await env.KB.get('faq', 'json');
    if (FQ) {
      let bc = null, ok = false;
      if (en) {
        const SW = new Set('you our the and are how why for was can did has his her its any what your would with have about that this there from they which could should tell please does when were will into more most also just like make made than them then'.split(' '));
        const W = x => new Set((String(x).toLowerCase().match(/[a-z]+/g) || []).filter(w => w.length > 2 && !SW.has(w)));
        const qa = W(q); let bs = 0, bx = false;
        for (const f of FQ) for (const v of f[0].split('|')) { const tb = W(v); let k = 0; for (const w of tb) if (qa.has(w)) k++; const sc = tb.size && k ? k / tb.size + 0.05 * k : 0; if (k / Math.max(qa.size, 1) >= 0.5 && sc > bs) { bs = sc; bc = f[1]; bx = k === qa.size && k === tb.size; } }
        ok = bs >= 0.65 && !!bc;
        if (ok && !bx) bc = bc.replace(/^[^~]*~[^~]*/, '[Q] ' + String(q).trim().slice(0, 90)); // near match: show the question actually asked
      } else {
        // Korean: every space-separated piece of a variant must appear in the question (spaces removed); longest wins.
        const qn = String(q).toLowerCase().replace(/\s+/g, ''); let bs = 0;
        for (const f of FQ) for (const v of f[0].split('|')) { const t = v.toLowerCase().split(' ').filter(Boolean); if (t.length && t.every(w => qn.includes(w))) { const sc = t.join('').length; if (sc > bs) { bs = sc; bc = f[1]; } } }
        ok = bs >= 2 && !!bc;
        if (ok) { const L = bc.split('~'); bc = '[Q] ' + String(q).trim().slice(0, 40) + '~' + (L[3] || L[L.length - 1]); }
      }
      if (ok) { fk = 'fq:' + [...bc].reduce((x, ch) => (x * 31 + ch.charCodeAt(0)) >>> 0, 7).toString(36); await env.KB.put(fk, bc.replace(/~/g, '\n')); }
    }
  } catch {}
  return { h, key: fk || key, personal, skip, en, live };
}

// Echo guard: while the wearer reads [A] aloud, the glasses hear it and send it as a new question.
// If the new text mostly matches the last card's question or answer, return the same card (screen stays).
const words = t => (String(t).toLowerCase().match(/[a-z']+/g) || []).filter(w => w.length > 2);
function overlap(a, b) { const A = new Set(words(a)), B = words(b); if (!B.length || !A.size) return 0; return B.filter(w => A.has(w)).length / B.length; }
let LAST = null;
async function lastGet(env) { if (LAST) return LAST; try { LAST = JSON.parse((await env.KB.get('lastcard')) || 'null'); } catch {} return LAST; }
async function lastSet(env, card) { LAST = card; try { await env.KB.put('lastcard', JSON.stringify(card), { expirationTtl: 600 }); } catch {} }
function echoOf(card, q) { if (!card) return false; const qa = (card.text.match(/^\[A\]\s*(.+)$/m) || [])[1] || ''; return overlap(qa, q) >= 0.6 || overlap(card.q, q) >= 0.8; }


// Gemini for general (non-personal) questions to save Claude API cost. Needs secret GEMINI_API_KEY.
// Personal questions (resume/knowledge base) always stay on Claude. Any Gemini failure falls back to Claude.
async function gemini(env, system, q, live) {
  if (!env.GEMINI_API_KEY) return '';
  try {
    const m = env.GEMINI_MODEL || 'gemini-flash-lite-latest';
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + m + ':generateContent', {
      method: 'POST',
      headers: { 'x-goog-api-key': env.GEMINI_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify(Object.assign({ systemInstruction: { parts: [{ text: live ? 'Search Google for current facts and answer briefly in the language of the question (Korean if Korean), plain text, 2-3 short sentences for a smart-glasses display. Now: ' + new Date().toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' }) + ' (Korea). If no place is named for weather, use Bucheon, Gyeonggi-do.' : system }] }, contents: [{ role: 'user', parts: [{ text: q }] }], generationConfig: { maxOutputTokens: 1200 } }, live ? { tools: [{ google_search: {} }] } : {})),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { console.log('gemini error', r.status, JSON.stringify(d).slice(0, 200)); return ''; }
    return ((d.candidates || [])[0]?.content?.parts || []).map(p => p.text || '').join('').trim();
  } catch (e) { console.log('gemini fail', String(e)); return ''; }
}


// Index of answered English questions (KV 'qidx2'), so a similar question reuses the saved answer.
const QSW = new Set('why are you your the and how what who for was can did does would could should have has with about this that there from they which when where were will into tell please our any also just like make made than them then here'.split(' '));
const cw = t => words(t).filter(w => !QSW.has(w));
function overlapW(a, b) { const A = new Set(cw(a)), B = cw(b); if (!B.length || !A.size) return 0; return B.filter(w => A.has(w)).length / B.length; }
async function qidxFind(env, q) {
  try { const list = JSON.parse((await env.KB.get('qidx2')) || '[]'); let best = null, bs = 0;
    // Only reuse for real look-alikes: at least 3 content words, and nearly the same words both ways.
    // (Short or half-heard questions like "why are you university" used to grab one stock answer every time.)
    if (cw(q).length < 3) return null;
    for (const it of list) { if (cw(it.q).length < 3) continue; const sc = Math.min(overlapW(it.q, q), overlapW(q, it.q)); if (sc > bs) { bs = sc; best = it; } }
    return bs >= 0.85 ? best.k : null; } catch { return null; }
}
async function qidxAdd(env, q, k) {
  try { const list = JSON.parse((await env.KB.get('qidx2')) || '[]').filter(it => it.k !== k); list.push({ q: q.slice(0, 160), k }); await env.KB.put('qidx2', JSON.stringify(list.slice(-300))); } catch {}
}

// Reading pace (kept in memory and in KV so it works across Cloudflare instances).
let PACE = 0;
async function paceWait(env, skip) {
  let until = PACE;
  if (env.KB) { try { until = Math.max(until, Number(await env.KB.get('pace')) || 0); } catch {} }
  const wait = until - Date.now();
  if (!skip && wait > 0) await new Promise(r => setTimeout(r, Math.min(wait, Number(env.PACE_MAX_MS || 15000))));
}
async function paceSet(env, text) {
  const ms = Math.max(3000, Math.min(Number(env.PACE_MAX_MS || 15000), text.length * Number(env.PACE_MS_PER_CHAR || 45)));
  PACE = Date.now() + ms;
  if (env.KB) { try { await env.KB.put('pace', String(PACE), { expirationTtl: 60 }); } catch {} }
}

// Numbered routing to laptop Claude Code sessions via Even Terminal ("1. ..." -> session [1]).
// Needs ET_URL (Tailscale Funnel URL of the laptop) and ET_TOKEN (Even Terminal token).
async function route2(req, env) {
  if (req.method !== 'POST' || !env.ET_URL || !env.ET_TOKEN) return null;
  const h = req.headers.get('authorization') || '';
  const tok = (h.match(/^Bearer\s+(.+)$/i) || [])[1] || h;
  if (!(tok.startsWith('sk-ant-') || (env.G2_TOKEN && tok === env.G2_TOKEN))) return null;
  let b; try { b = await req.json(); } catch { return null; }
  const ms = (b.messages || []).filter(m => m.role === 'user');
  const c = ms.length ? ms[ms.length - 1].content : '';
  const t = (typeof c === 'string' ? c : Array.isArray(c) ? c.map(p => p.text || '').join(' ') : '').trim();
  const base = env.ET_URL.replace(/\/+$/, '') + '/api';
  const H = { authorization: 'Bearer ' + env.ET_TOKEN, 'content-type': 'application/json' };
  const out = (text) => {
    const id = 'chatcmpl-r' + Date.now(), cr = Math.floor(Date.now() / 1e3), mdl = 'claude-code';
    const hd = { 'access-control-allow-origin': '*' };
    if (b.stream) {
      const ck = (d, f) => 'data: ' + JSON.stringify({ id, object: 'chat.completion.chunk', created: cr, model: mdl, choices: [{ index: 0, delta: d, finish_reason: f }] }) + '\n\n';
      return new Response(ck({ role: 'assistant', content: text }, null) + ck({}, 'stop') + 'data: [DONE]\n\n', { headers: { 'content-type': 'text/event-stream; charset=utf-8', ...hd } });
    }
    return new Response(JSON.stringify({ id, object: 'chat.completion', created: cr, model: mdl, choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }] }), { headers: { 'content-type': 'application/json; charset=utf-8', ...hd } });
  };
  const list = async () => {
    const r = await fetch(base + '/sessions?provider=claude&limit=100', { headers: H });
    if (!r.ok) throw new Error('laptop ' + r.status);
    return ((await r.json()).sessions || []);
  };
  const num = (s) => { const m = String(s.cwd || '').match(/[\\/](\d{1,2})$/); return m ? +m[1] : null; };
  try {
    if (/^(대화\s*)?(목록|리스트)|^list$/i.test(t)) {
      const seen = new Map();
      for (const s of await list()) { const k = num(s); if (k !== null && !seen.has(k)) seen.set(k, s); }
      const ss = [...seen.entries()].sort((x, y) => x[0] - y[0]);
      return out(ss.length ? ss.map(([k, s]) => k + '. ' + String(s.title || '').slice(0, 40)).join('\n') : '번호 대화가 아직 없어요. "1. 할 일"처럼 말하면 1번 대화가 만들어집니다.');
    }
    const m = t.match(/^\s*(\d{1,2})\s*(?:번)?\s*(?:대화)?\s*[.)\]:,]?\s+([\s\S]+)$/);
    if (!m) return null;
    const n = +m[1], msg = m[2].trim();
    const hit = (await list()).find(s => num(s) === n);
    const body = { provider: 'claude', text: msg };
    if (hit) body.sessionId = hit.id; else body.cwd = String(n);
    const pr = await fetch(base + '/prompt', { method: 'POST', headers: H, body: JSON.stringify(body) });
    if (!pr.ok) return out(n + '번 대화 전달 실패 (노트북 응답 ' + pr.status + ')');
    const sid = (await pr.json()).sessionId;
    let after = 0, seen = false, txt = '', done = false;
    const end = Date.now() + 20000;
    while (Date.now() < end && !done) {
      await new Promise(r => setTimeout(r, 2000));
      const r = await fetch(base + '/messages?provider=claude&sessionId=' + encodeURIComponent(sid) + '&after=' + after, { headers: H });
      if (!r.ok) continue;
      const j = await r.json();
      for (const x of j.messages || []) {
        after = Math.max(after, x.id || 0);
        if (x.type === 'user_prompt' && String(x.text || '').includes(msg.slice(0, 20))) { seen = true; txt = ''; }
        else if (seen && x.type === 'text' && x.text) txt += x.text;
        else if (seen && x.type === 'result') { done = true; if (!txt) txt = x.text || ''; }
      }
    }
    const head = n + '번 대화' + (hit ? '' : '(새로 만듦)') + ': ';
    return out(done ? head + (txt.trim().slice(0, 600) || '완료') : head + '전달했어요. 작업 중이니 Terminal 화면에서 확인하세요.');
  } catch (err) {
    return out('노트북 연결 실패: ' + (err && err.message || err) + '. 노트북 Even 터미널과 Tailscale Funnel이 켜져 있는지 확인하세요.');
  }
}


const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'GET,POST,OPTIONS',
};

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...cors } });
}

function oaError(message, status, type = 'invalid_request_error') {
  return json({ error: { message, type, code: status } }, status);
}

function textOf(content) {
  if (content == null) return '';
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) return content.map(p => (typeof p === 'string' ? p : p.text ?? p.content ?? '')).join('\n');
  if (typeof content === 'object') return content.text ?? JSON.stringify(content);
  return String(content);
}

function tokenFrom(req, url) {
  const h = req.headers.get('authorization') || '';
  const m = h.match(/^Bearer\s+(.+)$/i);
  return (m ? m[1] : h) || req.headers.get('x-api-key') || req.headers.get('api-key') || url.searchParams.get('token') || '';
}

function toAnthropic(body, env) {
  const system = [];
  const messages = [];
  for (const m of body.messages || []) {
    const role = m.role;
    const text = textOf(m.content).trim();
    if (!text) continue;
    if (role === 'system' || role === 'developer') { system.push(text); continue; }
    const r = role === 'assistant' ? 'assistant' : 'user';
    const prev = messages[messages.length - 1];
    if (prev && prev.role === r) prev.content += '\n\n' + text; else messages.push({ role: r, content: text });
  }
  if (!messages.length && body.prompt) messages.push({ role: 'user', content: textOf(body.prompt) });
  if (messages.length && messages[0].role !== 'user') messages.unshift({ role: 'user', content: '(continue)' });
  if (!system.length) system.push(EN(body) ? ENP : 'You are answering through Even Realities G2 smart glasses. Reply briefly in plain text (no markdown), in the language of the question, a few short sentences at most.');
  const max = Math.min(Number(body.max_tokens || body.max_completion_tokens || env.MAX_TOKENS || 600), 4096);
  return { model: env.MODEL || 'claude-sonnet-5-5', max_tokens: max, system: (env.PROFILE ? env.PROFILE + '\n\n' : '') + system.join('\n\n'), messages };
}

function sse(id, model, text) {
  const created = Math.floor(Date.now() / 1000);
  const chunk = (delta, finish) => 'data: ' + JSON.stringify({ id, object: 'chat.completion.chunk', created, model, choices: [{ index: 0, delta, finish_reason: finish }] }) + '\n\n';
  const out = chunk({ role: 'assistant', content: text }, null) + chunk({}, 'stop') + 'data: [DONE]\n\n';
  return new Response(out, { headers: { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-cache', ...cors } });
}

export default {
  async fetch(req, env) {
    const routed = await route2(req.clone(), env);
    if (routed) return routed;
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });

    const token = tokenFrom(req, url);
    // A Claude API key typed straight into the Even app token field is used as-is.
    const isKey = token.startsWith('sk-ant-');
    const authed = isKey || (env.G2_TOKEN && token === env.G2_TOKEN);

    // Tapo plug bridge: the home laptop polls /plug/next and reports with /plug/done (same G2 token).
    // Tapo plug bridge (push mode): the home laptop announces its Tailscale Funnel URL once (/plug/hello);
    // after that the server calls the laptop only when the glasses give a command. No polling, ~no storage writes.
    if (url.pathname.endsWith('/plug/hello')) {
      if (!authed) return oaError('Wrong or missing token', 401, 'authentication_error');
      let r = {}; try { r = await req.json(); } catch {}
      const u = String(r.url || '');
      if (!/^https:\/\/[a-z0-9.-]+\.ts\.net$/i.test(u)) return oaError('bad url', 400);
      let cur = null; try { cur = await env.KB.get('plugurl'); } catch {}
      if (cur !== u) { try { await env.KB.put('plugurl', u); } catch {} }
      return json({ ok: true });
    }
    if (url.pathname.endsWith('/plug/next') || url.pathname.endsWith('/plug/done')) return json({ cmd: null, note: 'push mode' });
    if (url.pathname.endsWith('/debug')) {
      if (!authed) return oaError('Wrong or missing token', 401, 'authentication_error');
      return json({ worker: 'ok', model: env.MODEL || 'claude-sonnet-5-5', hasAnthropicKey: !!env.ANTHROPIC_API_KEY, last });
    }
    if (req.method === 'GET') {
      if (url.pathname.endsWith('/models')) return json({ object: 'list', data: [{ id: env.MODEL || 'claude-sonnet-5-5', object: 'model', owned_by: 'anthropic' }] });
      return json({ ok: true, service: 'PersonaLens Claude bridge', post_to: '/v1/chat/completions' });
    }

    let body = {};
    try { body = await req.json(); } catch { body = {}; }
    last = {
      at: new Date().toISOString(), path: url.pathname, authed,
      sentModel: body.model, stream: !!body.stream, messageCount: (body.messages || []).length,
      lastUserText: textOf((body.messages || []).filter(m => m.role === 'user').pop()?.content).slice(0, 200),
      keys: Object.keys(body),
    };

    if (!env.G2_TOKEN) return oaError('Bridge not configured: add the G2_TOKEN secret', 500, 'server_error');
    if (!authed) return oaError('Wrong or missing token (Even app token must equal G2_TOKEN)', 401, 'authentication_error');
    if (!env.ANTHROPIC_API_KEY && !isKey) return oaError('Bridge not configured: add the ANTHROPIC_API_KEY secret', 500, 'server_error');

    const areq = toAnthropic(body, env);
    if (!areq.messages.length) return oaError('No user message in request', 400);

    // "작업 요청 …" from the glasses: only record the instruction as a GitHub issue (no AI call).
    // The real work is done later by Claude (a scheduled Claude session reads open 'glasses-task' issues).
    { const raw = String(areq.messages[areq.messages.length - 1].content || '');
      // Tapo plugs by voice: "TV 켜 줘", "선풍기 꺼", "다 꺼", "플러그 상태". The home laptop does the switching
      // (names = the plug names in the Tapo app). Only short command-like sentences, so "TV 켜는 법" stays a question.
      { const t = raw.trim().replace(/[.!?]+$/, '');
        const st0 = /^(플러그|타포|전원|기기)\s*상태/.test(t) || /^(plug|tapo)s?\s*status/i.test(t);
        const pm = t.length <= 24 && (t.match(/^(.{1,12}?)\s*(?:플러그|전원)?\s*(?:을|를)?\s*(?:좀\s*)?(켜|꺼|끄)(?:\s*(?:줘|줄래|주세요|라|봐))?$/) || t.match(/^turn\s+(on|off)\s+(?:the\s+)?(.{1,20})$/i) || t.match(/^turn\s+(?:the\s+)?(.{1,20}?)\s+(on|off)$/i));
        if (st0 || pm) {
          let act = 'status', target = 'all';
          if (pm) { const a = pm.slice(1).find(x => /^(켜|꺼|끄|on|off)$/i.test(x)); act = /켜|on/i.test(a) ? 'on' : 'off'; target = (pm.slice(1).find(x => x !== a) || 'all').trim(); }
          target = target.replace(/^(다시|또|한번\s*더)\s*/,'').replace(/\s*(다시|또)$/,'').trim();
          if (/^(다|전부|모두|모든\s*(플러그|전원|장치|기기)?|전원|장치|기기|플러그|all|everything|)$/i.test(target)) target = 'all';
          let msg, purl = null; try { purl = await env.KB.get('plugurl', { cacheTtl: 300 }); } catch {}
          if (!purl) msg = '[플러그] 집 노트북 주소가 아직 없음 (노트북 설치 필요)';
          else {
            try {
              const ac = new AbortController(); const tm = setTimeout(() => ac.abort(), 8000);
              const rr = await fetch(purl + (act === 'status' ? '/status' : '/plug'), { method: 'POST', signal: ac.signal,
                headers: { 'content-type': 'application/json', 'x-token': env.G2_TOKEN || '' }, body: JSON.stringify({ action: act, target }) });
              clearTimeout(tm);
              const st = await rr.json();
              if (!rr.ok) msg = '[플러그] 노트북 오류: ' + (st.error || rr.status);
              else {
                const head = act === 'status' ? '[플러그]' : '[플러그] ' + (target === 'all' ? '전부' : target) + (act === 'on' ? ' 켬' : ' 끔');
                msg = head + (st.plugs && st.plugs.length ? '\n' + st.plugs.map(p => p.name + ' ' + (p.on ? '켜짐' : '꺼짐')).join('\n') : '') + (st.note ? '\n' + st.note : '');
              }
            } catch (e) { msg = '[플러그] 집 노트북 연결 안 됨 (노트북 켜져 있는지, Tapo 창이 열려 있는지 확인)'; }
          }
          last.ok = true; last.via = 'plug';
          const pid = 'chatcmpl-p' + Date.now();
          return body.stream ? sse(pid, 'plug', msg) : json({ id: pid, object: 'chat.completion', created: Math.floor(Date.now() / 1000), model: 'plug', choices: [{ index: 0, message: { role: 'assistant', content: msg }, finish_reason: 'stop' }], usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 } });
        } }
      // "작업 요청" may come alone (the wearer pauses) — then the next utterance within 2 min is the task.
      const m = raw.match(/^[\s\S]{0,15}?(작업\s*요청|작업\s*지시|할\s*일\s*등록|task request)\s*[:,.!?]?\s*/i);
      let task = m ? raw.slice(m.index + m[0].length).trim() : '';
      let armed = false;
      if (!m && env.KB) { try { armed = !!(await env.KB.get('taskmode')); } catch {} if (armed) { task = raw.trim(); try { await env.KB.delete('taskmode'); } catch {} } }
      if (m && !task) {
        try { await env.KB.put('taskmode', '1', { expirationTtl: 120 }); } catch {}
        const w = '[작업] 할 일을 말씀해 주세요 (2분 안에)'; last.ok = true; last.via = 'task-wait';
        const wid = 'chatcmpl-w' + Date.now();
        return body.stream ? sse(wid, 'task', w) : json({ id: wid, object: 'chat.completion', created: Math.floor(Date.now() / 1000), model: 'task', choices: [{ index: 0, message: { role: 'assistant', content: w }, finish_reason: 'stop' }], usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 } });
      }
      // "1번/2번/3번, …" picks which ongoing Claude session continues the work.
      let sess = 0;
      if (task) {
        const sm = task.match(/^\s*(?:클로드\s*)?(1|2|3|일|이|삼|첫|두|세)\s*(?:번|번째)?\s*(?:세션|작업)?\s*[,.:]?\s*/);
        if (sm && /번|세션|^\s*(?:클로드\s*)?[123]\s*[,.:]/.test(sm[0])) { sess = { '1': 1, '일': 1, '첫': 1, '2': 2, '이': 2, '두': 2, '3': 3, '삼': 3, '세': 3 }[sm[1]]; task = task.slice(sm[0].length).trim() || task; }
      }
      const SESS = ['일반', '1번 이븐글래스', '2번 클라우드 수업', '3번 AI 교육기획'];
      if (task) {
        let msg;
        if (!env.GITHUB_TOKEN) msg = '[작업] 등록 실패: 서버에 GITHUB_TOKEN이 없습니다.';
        else try {
          const r = await fetch('https://api.github.com/repos/' + (env.TASK_REPO || 'bsmkorea1216sj/EvenGlass') + '/issues', {
            method: 'POST',
            headers: { authorization: 'Bearer ' + env.GITHUB_TOKEN, accept: 'application/vnd.github+json', 'user-agent': 'personalens-bridge', 'content-type': 'application/json' },
            body: JSON.stringify({ title: '[안경] ' + task.slice(0, 70), body: task + '\n\n— G2 안경 음성으로 등록 (' + new Date().toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' }) + ')', labels: ['glasses-task', 'session-' + sess, /영상|동영상|유튜브|쇼츠|썸네일|자막|편집|video|youtube|shorts|thumbnail/i.test(task) ? 'for-chatgpt' : 'for-claude'] }),
          });
          const d = await r.json().catch(() => ({}));
          msg = r.ok ? '[작업 등록] #' + d.number + '\n' + task.slice(0, 120) + (/영상|동영상|유튜브|쇼츠|썸네일|자막|편집|video|youtube|shorts|thumbnail/i.test(task) ? '\n→ ChatGPT 담당' : '\n→ Claude ' + SESS[sess]) : '[작업] 등록 실패 (' + r.status + ')';
        } catch (e) { msg = '[작업] 등록 실패: ' + String(e).slice(0, 60); }
        last.ok = true; last.via = 'task';
        const tid = 'chatcmpl-t' + Date.now();
        return body.stream ? sse(tid, 'task', msg) : json({ id: tid, object: 'chat.completion', created: Math.floor(Date.now() / 1000), model: 'task', choices: [{ index: 0, message: { role: 'assistant', content: msg }, finish_reason: 'stop' }], usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 } });
      } }
    const P = await PLAN(areq, body, env);
    last.personal = P.personal; last.model = P.h.model;
    const qtext = P.h.messages[P.h.messages.length - 1].content;
    if (P.en && env.KB && !P.skip) {
      const card = await lastGet(env);
      if (echoOf(card, qtext)) { last.echo = true; console.log(JSON.stringify({ echo: true, q: qtext.slice(0, 80) })); const eid = 'chatcmpl-e' + Date.now(); return body.stream ? sse(eid, P.h.model, card.text) : json({ id: eid, object: 'chat.completion', created: Math.floor(Date.now() / 1000), model: P.h.model, choices: [{ index: 0, message: { role: 'assistant', content: card.text }, finish_reason: 'stop' }], usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 } }); }
    }
    if (P.key) {
      let hit = await env.KB.get(P.key).catch(() => null);
      if (!hit && P.en) { const sk = await qidxFind(env, qtext); if (sk) hit = await env.KB.get(sk).catch(() => null); }
      if (hit) { if (P.en) { await paceWait(env, P.skip); await paceSet(env, hit); await lastSet(env, { q: qtext, text: hit }); } last.ok = true; last.cache = 'hit'; const cid = 'chatcmpl-c' + Date.now(); return body.stream ? sse(cid, P.h.model, hit) : json({ id: cid, object: 'chat.completion', created: Math.floor(Date.now() / 1000), model: P.h.model, choices: [{ index: 0, message: { role: 'assistant', content: hit }, finish_reason: 'stop' }], usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 } }); }
    }
    const pw = P.en ? paceWait(env, P.skip) : Promise.resolve();
    if (!P.personal) {
      const gt = await gemini(env, typeof P.h.system === 'string' ? P.h.system : '', qtext, P.live);
      if (gt) {
        await pw; if (P.en) { await paceSet(env, gt); await lastSet(env, { q: qtext, text: gt }); }
        console.log(JSON.stringify({ q: qtext.slice(0, 80), via: 'gemini', preview: gt.slice(0, 200) }));
        last.ok = true; last.via = 'gemini';
        if (P.key) { try { await env.KB.put(P.key, gt, { expirationTtl: 2592000 }); } catch {} }
        const gid = 'chatcmpl-g' + Date.now();
        return body.stream ? sse(gid, 'gemini', gt) : json({ id: gid, object: 'chat.completion', created: Math.floor(Date.now() / 1000), model: 'gemini', choices: [{ index: 0, message: { role: 'assistant', content: gt }, finish_reason: 'stop' }], usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 } });
      }
    }
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': isKey ? token : env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify(P.h),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      const msg = data?.error?.message || ('Claude API error ' + r.status);
      last.claudeError = r.status + ' ' + msg; console.log('claude error', r.status, msg);
      return oaError('Claude: ' + msg, r.status === 401 ? 401 : 502, 'upstream_error');
    }
    const text = (data.content || []).filter(b => b.type === 'text').map(b => b.text).join('').trim() || '\uB2F5\uBCC0\uC744 \uB9CC\uB4E4\uC9C0 \uBABB\uD588\uC5B4\uC694. \uB2E4\uC2DC \uBB3C\uC5B4\uBD10 \uC8FC\uC138\uC694.';
    await pw; if (P.en) { await paceSet(env, text); await lastSet(env, { q: qtext, text }); }
    console.log(JSON.stringify({ q: P.h.messages[P.h.messages.length - 1].content.slice(0, 80), personal: P.personal, model: P.h.model, stop: data.stop_reason, len: text.length, types: (data.content || []).map(b => b.type).join(','), preview: text.slice(0, 200) }));
    last.ok = true; last.replyPreview = text.slice(0, 120);
    if (P.key && text && data.stop_reason !== 'max_tokens') { last.cache = 'stored'; try { await env.KB.put(P.key, text, { expirationTtl: 31536000 }); } catch {} if (P.en) await qidxAdd(env, qtext, P.key); }
    const id = 'chatcmpl-' + (data.id || Date.now());
    const model = P.h.model;
    if (body.stream) return sse(id, model, text);
    return json({
      id, object: 'chat.completion', created: Math.floor(Date.now() / 1000), model,
      choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }],
      usage: { prompt_tokens: data.usage?.input_tokens || 0, completion_tokens: data.usage?.output_tokens || 0, total_tokens: (data.usage?.input_tokens || 0) + (data.usage?.output_tokens || 0) },
    });
  },
};
