import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { examples } from '../../src/examples.js';
import { normalize, isDefault, DEFAULTS } from '../../src/document.js';
import { isDate } from '../../src/model/dates.js';
import { FORMATS, formatOf, resolveFormat } from '../../src/formats/registry.js';
import { app } from '../../src/app-config.js';

const file = name => new URL(`../../${name}`, import.meta.url);

test('browser config matches the JSON the kit checks', async () => {
  assert.deepEqual(app, JSON.parse(await fs.readFile(file('app-config.json'), 'utf8')));
});
test('examples are valid, unique, pinned and have covers', async () => {
  const ids = new Set();
  for (const example of examples) {
    assert.ok(!ids.has(example.id), example.id); ids.add(example.id);
    assert.deepEqual(normalize(example.document), example.document, example.id);
    assert.ok(isDate(example.document.todo.today), `${example.id} pins today`);
    assert.equal(example.cover, `covers/${example.id}.png`);
    await fs.access(file(example.cover));
  }
});
test('fills defaults and keeps source text', () => {
  assert.deepEqual(normalize({ src: 'x' }), { src: 'x', todo: { ...DEFAULTS } });
  assert.equal(isDefault(normalize({ src: '' })), true);
});
test('keeps valid settings', () => {
  const doc = normalize({ src: 's', todo: { format: 'tasklines', show: 'done', today: '2028-02-29', weekStart: 0 } });
  assert.deepEqual(doc.todo, { format: 'tasklines', layout: 'outline', show: 'done', today: '2028-02-29', weekStart: 0 });
  assert.equal(isDefault(doc), false);
});
test('rejects invalid documents visibly', () => {
  for (const bad of [null, [], { src: 1 }, { src: '', todo: [] }, ...[{ format: 'nope' }, { layout: 'spiral' }, { show: 'some' },
    { today: '2027-02-29' }, { today: '2027-13-01' }, { today: 20270301 }, { weekStart: 2 }, { junk: 1 }].map(todo => ({ src: '', todo }))])
    assert.throws(() => normalize(bad), Error, JSON.stringify(bad));
});
test('auto resolves to a registered format', () => {
  assert.equal(resolveFormat('auto', '- [ ] x'), 'tasklines');
  assert.equal(formatOf('auto', ''), FORMATS[0]);
});
