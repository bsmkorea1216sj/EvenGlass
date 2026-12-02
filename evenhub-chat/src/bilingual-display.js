// G2 display formatter: no personal data, keys or API calls in this module.
const MAX_LINE = 64;
const MAX_CHARS = 240;
const clean = value => String(value ?? '').replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
const clip = (value, n = MAX_LINE) => {
  const text = clean(value);
  return text.length > n ? text.slice(0, n - 1) + '…' : text;
};

/**
 * Render a compact Korean translation and two grounded English reply suggestions.
 * source is 'personal' only when the upstream engine has verified evidence cards.
 * This is display-only: it does not fabricate personal facts or generate answers.
 */
export function formatBilingualG2({ english = '', korean = '', replies = [], source = 'none' } = {}) {
  const candidates = Array.isArray(replies) ? replies : [];
  const lines = [
    'EN ' + clip(english),
    'KO ' + clip(korean),
    source === 'personal' ? '근거: 개인자료 확인' : '근거: 개인자료 미확인',
    '1 ' + clip(candidates[0]?.english ?? candidates[0]?.text ?? ''),
    '2 ' + clip(candidates[1]?.english ?? candidates[1]?.text ?? '')
  ];
  return Array.from(lines.join('\n')).slice(0, MAX_CHARS).join('');
}

export function validateGroundedReplies({ replies = [], evidence = [] } = {}) {
  if (!Array.isArray(replies) || !Array.isArray(evidence) || evidence.length === 0) return false;
  return replies.length >= 2 && replies.slice(0, 2).every(r =>
    typeof (r?.english ?? r?.text) === 'string' &&
    (r.english ?? r.text).trim().length > 0 &&
    Array.isArray(r.evidence) && r.evidence.length > 0 &&
    r.evidence.every(id => evidence.some(card => card.id === id))
  );
}
