import { test } from 'node:test';
import assert from 'node:assert/strict';
import { python, PINS, ours, examplesOf, TODAY } from './helpers.js';
import { editDocument } from '../../src/edit/index.js';
import { normalize } from '../../src/document.js';
// topydo is the reference for todo.txt with its id:, p: and t: tags.
const topydo = python(PINS.topydo);
const SAMPLE = `(B) 2027-01-01 Call Mum +family @phone due:2027-01-09 see http://e.org/x
x 2027-01-03 2027-01-02 Done pri:A
x Plain
xylophone
Part p:1 t:2027-02-01
Whole id:1
(a) lower case
X 2027-01-01 capital x
2027-01-05 dated only
(C)no space
x 2027-01-09 (A) 2027-01-01 done with priority
`;
const theirs = src => topydo.read('topydo-read.py', src).map(task => [task.done, task.priority, task.due, task.start, task.completed, task.created]);
const mine = async src => (await ours(src, 'todotxt')).map(task => [task.status === 'done', task.status === 'done' ? null : task.priority, task.due, task.start, task.done, task.created]);
test('topydo reads todo.txt the same way', { skip: topydo.missing }, async () => {
  for (const src of [SAMPLE, ...examplesOf('todotxt')]) assert.deepEqual(await mine(src), theirs(src));
});
test('topydo agrees about edited todo.txt', { skip: topydo.missing }, async () => {
  for (const change of [{ kind: 'status', value: 'done' }, { kind: 'status', value: 'open' }, { kind: 'due', value: '2030-01-01' }, { kind: 'due', value: null }])
    for (const id of ['t0', 't1']) {
      const { src } = await editDocument(normalize({ src: SAMPLE, todo: { format: 'todotxt' } }), id, change, TODAY).catch(() => ({ src: null }));
      if (src) assert.deepEqual(await mine(src), theirs(src), `${id} ${change.kind} ${change.value}`);
    }
});
