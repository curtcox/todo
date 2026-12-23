import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { parseSuite, validateReferences } from '../../vendor/fragment-kit-v0.12.0/src/ai/index.js';
import { applyOutput, validateDocument } from '../../vendor/fragment-kit-v0.12.0/src/ai/change/apply.js';
import { changePrompt } from '../../vendor/fragment-kit-v0.12.0/src/ai/prompts.js';
import { type } from '../../src/config.js';
import { examples } from '../../src/examples.js';
import { FORMATS } from '../../src/formats/registry.js';

test('the AI suite covers every format, and its checks tell good answers from bad', async () => {
  const suite = JSON.parse(await fs.readFile(new URL('../../ai-suite.json', import.meta.url), 'utf8'));
  for (const { id } of FORMATS) assert.ok(suite.cases.some(item => item.id === `${id}-done`), id);
  await validateReferences(parseSuite(structuredClone(suite), type), type);
});
test('proposals are screened', () => {
  const base = validateDocument(type, { src: '- [ ] A', todo: { format: 'gfm' } }), propose = output => applyOutput({ type, snapshot: base, output: { summary: 'x', edits: [], ...output } });
  assert.equal(propose({ edits: [{ path: '/src', find: '[ ]', replace: '[x]' }] }).src, '- [x] A');
  assert.equal(propose({ settings: { todo: { format: 'gfm', layout: 'board', show: 'all', today: null, weekStart: 1 } } }).todo.layout, 'board');
  assert.throws(() => propose({ settings: { todo: { layout: 'sideways' } } }), /Unknown todo layout/);
  assert.throws(() => propose({ edits: [{ path: '/todo/layout', find: 'outline', replace: 'board' }] }), /cannot be changed/);
  assert.throws(() => propose({ edits: [{ path: '/src', find: '- [ ] A', replace: 'gantt\nA :2027-01-01, 1d' }] }), /failed application validation/);
});
test('the prompt describes every format', async () => {
  const { messages } = await changePrompt({ type, snapshot: validateDocument(type, examples[0].document), request: 'Add a task.' });
  for (const { id } of FORMATS) assert.match(messages[0].content, new RegExp(id, 'i'));
  assert.ok(new TextEncoder().encode(type.ai.describe).length < 4096);
});
