import test from 'node:test';
import assert from 'node:assert/strict';
import { formatBilingualG2, validateGroundedReplies } from '../src/bilingual-display.js';

test('formats English, Korean and two suggestions in one panel', () => {
  const s = formatBilingualG2({ english: 'What do you teach?', korean: '어떤 과목을 가르치나요?', replies: [{english:'I teach cloud computing.'},{english:'My courses focus on AI.'}], source:'personal' });
  assert.match(s, /EN What do you teach\?/);
  assert.match(s, /KO 어떤 과목을 가르치나요\?/);
  assert.match(s, /1 I teach cloud computing\./);
  assert.match(s, /2 My courses focus on AI\./);
  assert.ok(s.length <= 240);
});

test('rejects unsupported personal claims', () => {
  assert.equal(validateGroundedReplies({ replies:[{english:'I published a paper.',evidence:['X']},{english:'I am a professor.',evidence:['X']}], evidence:[] }), false);
  assert.equal(validateGroundedReplies({ replies:[{english:'I published a paper.',evidence:['X']},{english:'I am a professor.',evidence:['Y']}], evidence:[{id:'X'}] }), false);
});

test('long inputs retain both replies inside the G2 display limit', () => {
  const sample = '🙂'.repeat(100);
  const panel = formatBilingualG2({
    english: sample, korean: sample,
    replies: [{english: sample}, {english: sample}]
  });
  assert.ok(Array.from(panel).length <= 240);
  assert.equal(panel.split('\n').at(-1), '2 ' + '🙂'.repeat(47) + '…');
});

test('accepts replies with verified evidence ids', () => {
  assert.equal(validateGroundedReplies({ replies:[{english:'A',evidence:['F1']},{english:'B',evidence:['F1']}], evidence:[{id:'F1'}] }), true);
});
