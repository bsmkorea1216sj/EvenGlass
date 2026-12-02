/**
 * Even Terminal local host client (read-only).
 * No user transcript, persona cards, prompts, or keys are sent.
 * ET_HOST / ET_TOKEN are provided at runtime, never committed.
 * Node.js 22.19+; run: node even-terminal/health-check.mjs
 */
const host = process.env.ET_HOST || 'http://127.0.0.1:3456';
const token = process.env.ET_TOKEN;
function normalizeHost(value) {
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new Error('ET_HOST must be a plain HTTP(S) origin');
  }
  return url.origin;
}
const origin = normalizeHost(host);
const timeoutMs = 5000;
async function request(path, authenticated = false) {
  if (authenticated && !token) throw new Error('ET_TOKEN is required for authenticated endpoints');
  const response = await fetch(origin + path, {
    headers: authenticated ? { Authorization: 'Bearer ' + token } : {},
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(path + ' HTTP ' + response.status);
  return response.json();
}
try {
  const health = await request('/health');
  if (health?.status !== 'ok') throw new Error('Unexpected /health response');
  console.log('Even Terminal host reachable:', origin);
  if (!token) {
    console.log('Pairing token not set. Set ET_TOKEN locally to check provider availability.');
  } else {
    const providers = await request('/api/providers', true);
    // Do not print raw response (may contain host or session details).
    const list = Array.isArray(providers) ? providers : Array.isArray(providers?.providers) ? providers.providers : [];
    console.log('Authenticated provider directory reachable. Entries:', list.length);
  }
} catch (error) {
  console.error('Host check failed:', error?.message ?? 'Unknown error');
  process.exitCode = 1;
}
