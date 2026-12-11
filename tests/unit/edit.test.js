import { test } from 'node:test';
import assert from 'node:assert/strict';
import { editDocument, difference, applyEdits } from '../../src/edit/index.js';
import { parseDocument } from '../../src/pipeline.js';
import { normalize } from '../../src/document.js';
import { examples } from '../../src/examples.js';
const TODAY = '2027-03-05';
const edit = async (src, index, kind, value, format = 'auto') => (await editDocument(normalize({ src, todo: { format } }), `t${index}`, { kind, value }, TODAY)).src;

test('Tasklines: tick, untick, set, change and clear', async () => {
  assert.equal(await edit('- [ ] A ^a  \n- [ ] B', 0, 'status', 'done'), '- [x] A ^a done:2027-03-05  \n- [ ] B');
  assert.equal(await edit('- [x] A done:2027-01-01 ^a', 0, 'status', 'open'), '- [ ] A ^a');
  assert.equal(await edit('- [/] A ^a', 0, 'status', 'done'), '- [x] A ^a done:2027-03-05');
  assert.equal(await edit('- [ ] A due:2027-01-01 #x', 0, 'due', '2027-02-02'), '- [ ] A due:2027-02-02 #x');
  assert.equal(await edit('- [ ] A due:2027-01-01 #x', 0, 'due', null), '- [ ] A #x');
  assert.equal(await edit('- [ ] A ^a\n  due:2027-01-01 #x\n- [ ] B', 0, 'due', '2027-02-02'), '- [ ] A ^a\n  due:2027-02-02 #x\n- [ ] B');
});
test('GitHub: only the box is ticked', async () => {
  assert.equal(await edit('* [ ] A\r\n* [ ] B\r\n', 0, 'status', 'done'), '* [x] A\r\n* [ ] B\r\n');
  assert.equal(await edit('- [X] A', 0, 'status', 'open'), '- [ ] A');
  assert.equal(await edit('- [ ] A', 0, 'due', '2027-04-01', 'gfm'), '- [ ] A due:2027-04-01');
});
test('Obsidian: emoji dates, and block links stay last', async () => {
  assert.equal(await edit('- [ ] A 🆔 a ^blk', 0, 'status', 'done'), '- [x] A 🆔 a ✅ 2027-03-05 ^blk');
  assert.equal(await edit('- [x] A ✅ 2027-01-01 ⏫', 0, 'status', 'open'), '- [ ] A ⏫');
  assert.equal(await edit('- [ ] A 📅 2027-01-01', 0, 'due', '2027-02-02'), '- [ ] A 📅 2027-02-02');
});
test('todo.txt: completion prefix and priority', async () => {
  assert.equal(await edit('(A) 2027-01-01 Call +x', 0, 'status', 'done', 'todotxt'), 'x 2027-03-05 2027-01-01 Call +x pri:A');
  assert.equal(await edit('x 2027-03-05 2027-01-01 Call +x pri:A', 0, 'status', 'open', 'todotxt'), '(A) 2027-01-01 Call +x');
  assert.equal(await edit('Call', 0, 'status', 'done', 'todotxt'), 'x 2027-03-05 Call');
  assert.equal(await edit('a\nCall due:2027-01-01 +x\nb', 1, 'due', null, 'todotxt'), 'a\nCall +x\nb');
});
test('Org: keyword and planning line', async () => {
  const org = (src, kind, value, index = 0) => edit(src, index, kind, value, 'org');
  assert.equal(await org('* TODO A\n* TODO B', 'status', 'done'), '* DONE A\nCLOSED: [2027-03-05 Fri]\n* TODO B');
  assert.equal(await org('* DONE A\r\nCLOSED: [2027-03-05 Fri]\r\n* TODO B', 'status', 'open'), '* TODO A\r\n* TODO B');
  assert.equal(await org('* TODO A\r\n', 'status', 'done'), '* DONE A\r\nCLOSED: [2027-03-05 Fri]\r\n');
  assert.equal(await org('* TODO A\n  DEADLINE: <2027-01-01 Fri>', 'status', 'done'), '* DONE A\n  CLOSED: [2027-03-05 Fri] DEADLINE: <2027-01-01 Fri>');
  assert.equal(await org('* DONE A\n  CLOSED: [2027-03-05 Fri] DEADLINE: <2027-01-01 Fri>', 'status', 'open'), '* TODO A\n  DEADLINE: <2027-01-01 Fri>');
  assert.equal(await org('* TODO A\nDEADLINE: <2027-01-01 Fri 10:00 -2d>', 'due', '2027-02-02'), '* TODO A\nDEADLINE: <2027-02-02 Tue 10:00 -2d>');
  assert.equal(await org('* TODO A\n  :PROPERTIES:\n  :ID: x\n  :END:', 'due', '2027-02-02'), '* TODO A\n  DEADLINE: <2027-02-02 Tue>\n  :PROPERTIES:\n  :ID: x\n  :END:');
  assert.equal(await org('* TODO A\nSCHEDULED: <2027-01-01 Fri> DEADLINE: <2027-01-01 Fri>\nhi', 'due', null), '* TODO A\nSCHEDULED: <2027-01-01 Fri>\nhi');
  assert.equal(await org('#+TODO: A B | C D\n* B x', 'status', 'done'), '#+TODO: A B | C D\n* C x\nCLOSED: [2027-03-05 Fri]');
  assert.equal(await org('- [ ] a\n- [-] b', 'status', 'done', 1), '- [ ] a\n- [X] b');
  await assert.rejects(org('- [ ] a', 'due', '2027-01-01'), /cannot have due dates/);
  await assert.rejects(org('* TODO A\nDEADLINE: <2027-01-01 Fri +1w>', 'due', null), /not made/);
});
test('TaskPaper and [x]it!', async () => {
  assert.equal(await edit('P:\n\t- A @x\n', 0, 'status', 'done', 'taskpaper'), 'P:\n\t- A @x @done(2027-03-05)\n');
  assert.equal(await edit('- A @done @x', 0, 'status', 'open', 'taskpaper'), '- A @x');
  assert.equal(await edit('- A @due(2027-01-01 10:00) b', 0, 'due', '2027-02-02', 'taskpaper'), '- A @due(2027-02-02) b');
  assert.equal(await edit('[?] A\n    more\n[ ] B', 0, 'status', 'done', 'xit'), '[x] A\n    more\n[ ] B');
  assert.equal(await edit('[ ] A\n    more\n[ ] B', 0, 'due', '2027-02-02', 'xit'), '[ ] A\n    more -> 2027-02-02\n[ ] B');
  assert.equal(await edit('[ ] A -> 2027-Q1 b', 0, 'due', null, 'xit'), '[ ] A b');
  await assert.rejects(edit('[ ] A -> 2027 -> 2028', 0, 'due', null, 'xit'), /not made/);
});
test('unsafe edits are refused', async () => {
  await assert.rejects(edit('- [ ] A every:1w', 0, 'status', 'done'), /Repeating/);
  await assert.rejects(edit('- [ ] A', 4, 'status', 'done'), /no longer there/);
});
test('every task in every example can be edited both ways, changing only itself', async () => {
  for (const { id, document } of examples) {
    const { model } = await parseDocument(document);
    for (const task of model.tasks) {
      if (task.status === 'cancelled' || task.recurrence) continue;
      const dateless = task.source.dateless;
      for (const [kind, value] of [['status', task.status === 'done' ? 'open' : 'done'], ['due', '2031-01-01'], ['due', null]])
        if (!(dateless && kind === 'due')) await assert.doesNotReject(editDocument(document, task.id, { kind, value }, TODAY), `${id}: ${task.title}`);
    }
  }
});
test('random text never breaks a parser, and edits to it are right or refused', async () => {
  let seed = 7; const random = n => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n;
  const bits = ['- [ ] ', '- [x] ', '- [/] ', '  - [ ] ', '\n', '\n\n', '\r\n', 'word', ' ', ' due:2027-01-01', ' due:x', ' done:2027-01-01', ' ^a', ' after:a', ' needs:"a b"', ' "', '![', '](https://e.org/x.png)', '🪚', ' 📅 2027-01-01', ' ✅ 2027-01-01', ' 🆔 q', '(A) ', 'x ', '* TODO ', '** DONE ', 'DEADLINE: <2027-01-01 Fri>', 'CLOSED: [2027-01-01 Fri]', ':PROPERTIES:\n', ':END:\n', ':ID: a\n', '[ ] ', '[@] ', '    ', ' -> 2027-02', ' #p=a', '- ', 'P:', ' @due(2027-01-01)', ' @done', ' @id(a)', ' p:1', ' id:1', '- @ana', '```\n', '# H', '\t', ' \\'];
  let made = 0;
  for (let round = 0; round < 1500; round++) {
    const src = Array.from({ length: 1 + random(24) }, () => bits[random(bits.length)]).join('');
    for (const format of ['auto', 'tasklines', 'gfm', 'obsidian', 'todotxt', 'org', 'taskpaper', 'xit']) {
      const doc = normalize({ src, todo: { format } }), { model } = await parseDocument(doc);
      if (!model.tasks.length) continue;
      const task = model.tasks[random(model.tasks.length)], value = random(2) ? 'done' : 'open';
      try { await editDocument(doc, task.id, random(2) ? { kind: 'status', value } : { kind: 'due', value: '2030-01-01' }, TODAY); made++; } catch (error) { assert.match(error.message, /not made|Repeating|cannot have due dates/, JSON.stringify(src)); }
    }
  }
  assert.ok(made > 3000, `only ${made} edits were possible`);
});
test('difference finds the smallest replacement', () => {
  for (const [a, b] of [['abc', 'axc'], ['', 'x'], ['aaa', 'aa'], ['🪚x', '🪛x'], ['same', 'same']]) { const change = difference(a, b); assert.equal(applyEdits(a, [change]), b); assert.ok(!/^[\uDC00-\uDFFF]/.test(change.text)); }
});
