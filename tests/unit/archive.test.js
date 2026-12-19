import { test } from 'node:test';
import assert from 'node:assert/strict';
import { archiveTasks, archivable, archiveProblems } from '../../src/edit/archive.js';
import { parseDocument } from '../../src/pipeline.js';
import { normalize } from '../../src/document.js';
const TODAY = '2027-03-05';
const doc = src => normalize({ src, todo: { format: 'tasklines' } });
const model = async src => (await parseDocument(doc(src))).model;
const id = (list, title) => list.tasks.find(task => task.title === title).id;
const archive = async (list, stored, titles) => { const m = await model(list); return archiveTasks(doc(list), doc(stored), titles.map(title => id(m, title)), { today: TODAY }); };
const HEADER = '# Work: archive\n\nMoved.\n';

const LIST = `# Work

- @claude can:js

- [x] Loose ^loose done:2027-01-01

## Done things

Some prose.

- [x] A ^a done:2027-01-01 gives:pipeline
  - [x] A1 done:2027-01-01
  A note.
- [-] B ^b after:a
- [x] C ^c after:a done:2027-01-02

## Gone

- [x] G ^g done:2027-01-01

## Open

- [ ] D after:c
- [ ] E needs:pipeline
- [x] R every:1w done:2027-03-01
`;

test('a sweep keeps what anything left still names, and says why', async () => {
  const m = await model(LIST), top = m.tasks.filter(task => task.parent === null).map(task => task.id);
  const { ids, kept } = archivable(m, top);
  assert.deepEqual(ids.map(item => m.tasks.find(task => task.id === item).title), ['Loose', 'B', 'G']);
  const why = Object.fromEntries([...kept].map(([item, reasons]) => [m.tasks.find(task => task.id === item).title, reasons.join('; ')]));
  assert.deepEqual(why, {
    A: '“E” (line 24) needs “pipeline”, which only it gives',
    C: '“D” (line 23) waits for it',
    D: 'it is neither done nor cancelled',
    E: 'it is neither done nor cancelled',
    R: 'it repeats',
  });
});
test('named tasks are refused for each reason that applies', async () => {
  const m = await model(LIST), problems = (...titles) => [...archiveProblems(m, titles.map(title => id(m, title)), { taken: new Set(['g']) }).values()].map(reasons => reasons.join('; '));
  assert.deepEqual(problems('A1'), ['it is part of ^a “A” (line 11); archive that instead']);
  assert.deepEqual(problems('G'), ['the name “g” is already used in the archive']);
  assert.deepEqual(problems('A', 'C', 'B'), ['“E” (line 24) needs “pipeline”, which only it gives', '“D” (line 23) waits for it']);
  assert.deepEqual(problems('Loose', 'B'), []);
  assert.deepEqual(await model('- [x] P\n  - [ ] Q\n').then(list => [...archiveProblems(list, ['t0']).values()][0]), ['it has parts still open: “Q” (line 2)']);
});
test('tasks move with their parts and notes, under a heading of their section, and emptied headings go', async () => {
  const out = await archive(LIST, `${HEADER}\n## Done things\n\n- [x] Old ^old done:2026-01-01\n`, ['Loose', 'B', 'G']);
  assert.equal(out.list, `# Work

- @claude can:js

## Done things

Some prose.

- [x] A ^a done:2027-01-01 gives:pipeline
  - [x] A1 done:2027-01-01
  A note.
- [x] C ^c after:a done:2027-01-02

## Open

- [ ] D after:c
- [ ] E needs:pipeline
- [x] R every:1w done:2027-03-01
`);
  assert.equal(out.archive, `${HEADER}
- [x] Loose ^loose done:2027-01-01

## Done things

- [x] Old ^old done:2026-01-01
- [-] B ^b after:a

## Gone

- [x] G ^g done:2027-01-01
`);
  assert.deepEqual(out.emptied, ['Gone']);
  assert.deepEqual(out.placed.map(item => item.line), [5, 10, 14]);
  assert.deepEqual(out.removed.map(item => item.line), [5, 6, 14, 17, 18, 19, 20]);
});
test('a task with parts moves whole, and the archive keeps its CRLF line endings', async () => {
  const out = await archive('# W\n\n- [x] A ^a done:2027-01-01\n  - [x] A1\n  A note.\n- [ ] B\n', `${HEADER}`.replace(/\n/g, '\r\n'), ['A']);
  assert.equal(out.list, '# W\n\n- [ ] B\n');
  assert.equal(out.archive, '# Work: archive\r\n\r\nMoved.\r\n\r\n- [x] A ^a done:2027-01-01\r\n  - [x] A1\r\n  A note.\r\n');
});
test('a task nested in a plain list item is unindented in the archive', async () => {
  const out = await archive('# W\n\n- Notes\n  - [x] Inner ^in\n    detail\n- [ ] B\n', HEADER, ['Inner']);
  assert.equal(out.list, '# W\n\n- Notes\n- [ ] B\n');
  assert.match(out.archive, /\n- \[x\] Inner \^in\n {2}detail\n$/);
});
test('an archived task may name one that stays; one that was dangling in the archive now resolves', async () => {
  const out = await archive('- [x] A ^a\n- [x] B ^b after:a\n', '# W: archive\n\n- [x] Old after:b\n', ['B']);
  assert.equal(out.archive, '# W: archive\n\n- [x] Old after:b\n- [x] B ^b after:a\n');
  assert.equal(out.list, '- [x] A ^a\n');
});
test('archiving refuses anything left that names an archived task, and other formats', async () => {
  await assert.rejects(archive('- [x] A ^a\n- [ ] B after:a\n', HEADER, ['A']), /“A” \(line 1\) cannot be archived: “B” \(line 2\) waits for it\./);
  await assert.rejects(archive('- [x] A ^a\n', '# W\n\n- [x] Also ^a\n', ['A']), /already used in the archive/);
  const todo = normalize({ src: 'x 2027-01-01 A\n', todo: { format: 'todotxt' } });
  await assert.rejects(archiveTasks(todo, doc(HEADER), ['t0'], { today: TODAY }), /Only Tasklines lists/);
  await assert.rejects(archive('- [x] A\n', HEADER, []), /Nothing was chosen/);
});
test('a move that would not read back is refused, whatever the cause', async () => {
  // An unclosed fence in the archive would hide the moved task.
  await assert.rejects(archive('- [x] A ^a\n- [ ] B\n', '# W\n\n```\ncode\n', ['A']), /This archive was not made, because the archive would not read back/);
});
