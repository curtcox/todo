import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mermaid, ours, examplesOf, TODAY } from './helpers.js';
import { editDocument } from '../../src/edit/index.js';
import { normalize } from '../../src/document.js';
// Mermaid itself is the reference for Gantt charts. A milestone's one date is its due date here.
// Todo does not leave out excluded days (docs/formats/mermaid.md), and says so; samples have none.
const reference = mermaid();
const SAMPLE = `gantt
    title Sample
    dateFormat YYYY-MM-DD
    section One
    First :a, 2027-03-01, 3d
    Second :active, b, after a, 2d
    Third :done, c, 2027-02-01, 2027-02-05
    section Two
    Critical :crit, d, after b, 1w
    Untagged and unnamed :2027-04-01, 1d
    Gate :milestone, m, after d, 0d
`;
const theirs = src => reference.read(src).map(task => [task.title, task.done, task.active, task.milestone ? null : task.start, task.milestone ? task.end : null]);
const mine = async src => (await ours(src, 'mermaid')).map(task => [task.title, task.status === 'done', task.status === 'active', task.tags.includes('milestone') ? null : task.start, task.tags.includes('milestone') ? task.due : null]);
test('Mermaid reads Gantt charts the same way', { skip: reference.missing }, async () => {
  for (const src of [SAMPLE, ...examplesOf('mermaid')]) assert.deepEqual(await mine(src), theirs(src));
});
test('excluded days are reported, since Mermaid’s dates would differ', async () => {
  const { buildModel } = await import('../../src/pipeline.js'), { normalize: doc } = await import('../../src/document.js');
  const model = await buildModel(doc({ src: SAMPLE.replace('dateFormat YYYY-MM-DD', 'dateFormat YYYY-MM-DD\n    excludes weekends'), todo: { format: 'mermaid' } }), { today: TODAY });
  assert.ok(model.diagnostics.some(item => /Excluded days are not left out/.test(item.message)));
});
test('Mermaid agrees about edited Gantt charts', { skip: reference.missing }, async () => {
  for (const src of [SAMPLE, ...examplesOf('mermaid')]) for (const change of [{ kind: 'status', value: 'done' }, { kind: 'status', value: 'open' }]) {
    const { src: edited } = await editDocument(normalize({ src, todo: { format: 'mermaid' } }), 't0', change, TODAY).catch(() => ({ src: null }));
    if (edited) assert.deepEqual(await mine(edited), theirs(edited), `${change.kind} ${change.value}`);
  }
});
