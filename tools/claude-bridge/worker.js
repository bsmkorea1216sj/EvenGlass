// PersonaLens Claude bridge for the Even app "Add agent" screen (Even AI -> Claude).
// Cloudflare Worker. Accepts OpenAI-style POST /v1/chat/completions and forwards to the
// Anthropic Messages API. Any model name the Even app sends is replaced with MODEL.
//
// Secrets / variables (Cloudflare: Worker > Settings > Variables and Secrets):
//   ANTHROPIC_API_KEY  (secret)  Claude API key (optional if the Even app token itself is an sk-ant- key)
//   G2_TOKEN           (secret)  any password you choose; put the same value in the Even app "token"
//   MODEL              (optional) default claude-sonnet-5-5 (cheaper: claude-haiku-5-5)
//   MAX_TOKENS         (optional) default 600
//   PROFILE            (optional, secret) background about the user, prepended to every system prompt
//
// Even app values:  URL   = https://<worker-name>.<your-subdomain>.workers.dev/v1/chat/completions
//                   token = the G2_TOKEN value
// Troubleshooting:  open https://<worker-url>/debug?token=<G2_TOKEN> in a browser to see the last request.

let last = { note: 'no request yet' };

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
  if (!system.length) system.push('You are answering through Even Realities G2 smart glasses. Reply briefly in plain text (no markdown), in the language of the question, a few short sentences at most.');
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
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });

    const token = tokenFrom(req, url);
    // A Claude API key typed straight into the Even app token field is used as-is.
    const isKey = token.startsWith('sk-ant-');
    const authed = isKey || (env.G2_TOKEN && token === env.G2_TOKEN);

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

    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': isKey ? token : env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify(areq),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      const msg = data?.error?.message || ('Claude API error ' + r.status);
      last.claudeError = r.status + ' ' + msg;
      return oaError('Claude: ' + msg, r.status === 401 ? 401 : 502, 'upstream_error');
    }
    const text = (data.content || []).filter(b => b.type === 'text').map(b => b.text).join('').trim();
    last.ok = true; last.replyPreview = text.slice(0, 120);
    const id = 'chatcmpl-' + (data.id || Date.now());
    const model = areq.model;
    if (body.stream) return sse(id, model, text);
    return json({
      id, object: 'chat.completion', created: Math.floor(Date.now() / 1000), model,
      choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }],
      usage: { prompt_tokens: data.usage?.input_tokens || 0, completion_tokens: data.usage?.output_tokens || 0, total_tokens: (data.usage?.input_tokens || 0) + (data.usage?.output_tokens || 0) },
    });
  },
};
