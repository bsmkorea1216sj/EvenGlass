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
