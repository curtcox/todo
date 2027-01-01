import { test } from 'node:test';
import assert from 'node:assert/strict';
import { editDocument, addTask, difference, applyEdits } from '../../src/edit/index.js';
import { convertDocument, WRITERS } from '../../src/convert/index.js';
import { parseDocument } from '../../src/pipeline.js';
import { normalize } from '../../src/document.js';
import { examples } from '../../src/examples.js';
import { EDITORS } from '../../src/formats/editors.js';
import { KINDS } from '../../src/edit/kinds.js';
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
test('Tasklines completion preserves evidence on a continuation line', async () => {
  const src = '- [ ] Ship ^ship\n  ref:https://example.org/pull/12,62b0528';
  assert.equal(await edit(src, 0, 'status', 'done'), '- [x] Ship ^ship\n  ref:https://example.org/pull/12,62b0528 done:2027-03-05');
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
test('iCalendar and Mermaid', async () => {
  const wrap = body => `BEGIN:VCALENDAR\nBEGIN:VTODO\nUID:a\n${body}END:VTODO\nEND:VCALENDAR\n`, ics = (body, kind, value) => edit(wrap(body), 0, kind, value, 'ical');
  assert.equal(await ics('SUMMARY:A\n', 'status', 'done'), wrap('SUMMARY:A\nSTATUS:COMPLETED\nCOMPLETED:20270305T120000Z\n'));
  assert.equal(await ics('STATUS:COMPLETED\nCOMPLETED:20270305T120000Z\nPERCENT-COMPLETE:100\n', 'status', 'open'), wrap('STATUS:NEEDS-ACTION\n'));
  assert.equal(await ics('SUMMARY:A\n', 'due', '2027-04-01'), wrap('SUMMARY:A\nDUE;VALUE=DATE:20270401\n'));
  assert.equal(await ics('DUE;TZID=X:20270101T090000\nSUMMARY:A\n', 'due', '2027-04-01'), wrap('DUE;TZID=X:20270401T090000\nSUMMARY:A\n'));
  assert.equal(await ics('DUE:20270101\nSUMMARY:A\n', 'due', null), wrap('SUMMARY:A\n'));
  assert.equal(await ics('SUMMARY:A\n'.replace('\n', '\r\n'), 'status', 'done'), wrap('SUMMARY:A\r\nSTATUS:COMPLETED\r\nCOMPLETED:20270305T120000Z\r\n'));
  const chart = (line, kind, value) => edit(`gantt\n  ${line}\n`, 0, kind, value, 'mermaid');
  assert.equal(await chart('A :a, 2027-03-01, 3d', 'status', 'done'), 'gantt\n  A :done, a, 2027-03-01, 3d\n');
  assert.equal(await chart('A : active, 2027-03-01, 3d', 'status', 'done'), 'gantt\n  A : done, 2027-03-01, 3d\n');
  assert.equal(await chart('A :done, crit, 2027-03-01, 3d', 'status', 'open'), 'gantt\n  A :crit, 2027-03-01, 3d\n');
  assert.equal(await chart('A :2027-03-01, 3d', 'due', '2027-03-09'), 'gantt\n  A :2027-03-01, 2027-03-10\n');
  await assert.rejects(chart('A :2027-03-01, 3d', 'due', null), /needs an end/);
});
const add = async (src, spec, format = 'tasklines') => { const result = await addTask(normalize({ src, todo: { format } }), spec); return [result.src, result.line]; };
test('Tasklines: in progress, cancelled, assignees and notes', async () => {
  assert.equal(await edit('- [ ] A ^a', 0, 'status', 'active'), '- [/] A ^a');
  assert.equal(await edit('- [x] A done:2027-01-01', 0, 'status', 'cancelled'), '- [-] A');
  assert.equal(await edit('- [/] A every:1w', 0, 'status', 'active'), '- [/] A every:1w');
  assert.equal(await edit('- [ ] A', 0, 'who', ['claude']), '- [ ] A who:claude');
  assert.equal(await edit('- [ ] A who:ana #x', 0, 'who', ['ana', 'claude']), '- [ ] A who:ana,claude #x');
  assert.equal(await edit('- [ ] A who:ana #x', 0, 'who', []), '- [ ] A #x');
  assert.equal(await edit('- [ ] A\n  ^a who:ana\n- [ ] B', 0, 'who', ['bo'], 'tasklines'), '- [ ] A\n  ^a who:bo\n- [ ] B');
  // Here Auto reads GitHub, where `^a` is not a field; a who: on the task line would make it Tasklines.
  await assert.rejects(edit('- [ ] A\n  ^a who:ana\n- [ ] B', 0, 'who', ['bo']), /not made/);
  assert.equal(await edit('- [ ] A\n- [ ] B', 0, 'note', ' Tests pass '), '- [ ] A\n  Tests pass\n- [ ] B');
  assert.equal(await edit('1. [ ] A\r\n   old\r\n   - [ ] P\r\n2. [ ] B', 0, 'note', 'new'), '1. [ ] A\r\n   old\r\n   - [ ] P\r\n   new\r\n2. [ ] B');
  assert.equal(await edit('- [ ] A\n  - [ ] P\n  note on A', 1, 'note', 'on P'), '- [ ] A\n  - [ ] P\n    on P\n  note on A');
  assert.equal(await edit('- [ ] P\n\t- [ ] A', 1, 'note', 'n'), '- [ ] P\n\t- [ ] A\n\t  n');
});
test('notes and assignees that would not read back are refused', async () => {
  for (const value of ['- a bullet', 'due:2027-01-01', '# heading', '```']) await assert.rejects(edit('- [ ] A\n- [ ] B', 0, 'note', value), /not made/, value);
  for (const value of ['', '  ', 'two\nlines']) await assert.rejects(edit('- [ ] A', 0, 'note', value), /one line/);
  await assert.rejects(edit('- [ ] A', 0, 'who', ['not a name']), /not made/);
  await assert.rejects(edit('- [ ] A who:ana who:bo', 0, 'who', ['cy']), /not made/);
});
test('only formats that can say so get the new edits', async () => {
  assert.equal(await edit('- [ ] A', 0, 'who', ['claude'], 'gfm'), '- [ ] A who:claude');
  assert.equal(await edit('- [ ] A 📅 2027-01-01', 0, 'status', 'active', 'obsidian'), '- [/] A 📅 2027-01-01');
  assert.equal(await edit('- [ ] A', 0, 'note', 'n', 'obsidian'), '- [ ] A\n  n');
  await assert.rejects(edit('- [ ] A', 0, 'status', 'active', 'gfm'), /GitHub checklist lists cannot have this edit/);
  for (const [format, src] of [['todotxt', 'A'], ['org', '* TODO A'], ['taskpaper', '- A'], ['xit', '[ ] A']])
    for (const change of [['status', 'active'], ['status', 'cancelled'], ['who', ['x']], ['note', 'n']]) await assert.rejects(edit(src, 0, ...change, format), /cannot have this edit/, `${format} ${change[0]}`);
});
test('adding a task: at the end, in a section, or as a part', async () => {
  const src = '# W\n\n## A\n\n* [ ] One ^one\n  - [ ] Part\n  a note\n* [ ] Two\n\n## B\n\nSome text.\n';
  assert.deepEqual(await add(src, { title: 'New', name: 'new', fields: ['after:one', 'who:claude'] }), [src + '\n- [ ] New ^new after:one who:claude\n', 14]);
  assert.deepEqual(await add(src, { title: 'New', section: 0 }), [src.replace('* [ ] Two\n', '* [ ] Two\n* [ ] New\n'), 9]);
  assert.deepEqual(await add(src, { title: 'New', section: 1 }), [src.replace('Some text.\n', 'Some text.\n\n- [ ] New\n'), 14]);
  assert.deepEqual(await add(src, { title: 'New', under: 't0' }), [src.replace('  a note\n', '  a note\n  - [ ] New\n'), 8]);
  assert.deepEqual(await add(src, { title: 'New', under: 't2' }), [src.replace('* [ ] Two\n', '* [ ] Two\n  - [ ] New\n'), 9]);
  assert.deepEqual(await add('# W\r\n\r\n## A\r\n', { title: 'New', section: 0 }), ['# W\r\n\r\n## A\r\n\r\n- [ ] New\r\n', 5]);
  assert.deepEqual(await add('', { title: 'First' }), ['- [ ] First\n', 1]);
  assert.deepEqual(await add('- [ ] A', { title: 'B' }), ['- [ ] A\n- [ ] B', 2]);
});
test('a task that would not read back as asked is not added', async () => {
  await assert.rejects(add('- [ ] A ^a', { title: 'B', name: 'a' }), /already used on line 1/);
  await assert.rejects(add('- [ ] A', { title: 'B', fields: ['due:tomorrow'] }), /title would read as “B due:tomorrow”/);
  await assert.rejects(add('- [ ] A', { title: 'B ^b' }), /title would read as “B”/);
  await assert.rejects(add('- [ ] A', { title: 'two\nlines' }), /one line/);
  await assert.rejects(add('- [ ] A', { title: 'B' }, 'gfm'), /cannot be added to GitHub checklist lists/);
  await assert.rejects(add('```\n- [ ] A', { title: 'B' }), /not be read as a task|not added/);
});
test('Tasklines: a repeating task is renewed, done again today, and other formats refuse', async () => {
  assert.equal(await edit('- [x] A ^a every:1w done:2027-01-01 #x\n- [ ] B', 0, 'renew'), '- [x] A ^a every:1w done:2027-03-05 #x\n- [ ] B');
  assert.equal(await edit('- [ ] A every:1m', 0, 'renew'), '- [x] A every:1m done:2027-03-05');
  assert.equal(await edit('- [/] A every:1y who:ana', 0, 'renew'), '- [x] A every:1y who:ana done:2027-03-05');
  await assert.rejects(edit('- [x] A done:2027-01-01', 0, 'renew'), /Only a repeating task is renewed/);
  await assert.rejects(edit('- [x] A 🔁 every week ✅ 2027-01-01', 0, 'renew', undefined, 'obsidian'), /cannot be renewed in Obsidian/);
  await assert.rejects(edit('x 2027-01-01 A rec:1w', 0, 'renew', undefined, 'todotxt'), /cannot be renewed in todo\.txt/);
  for (const { id, document } of examples) {
    const { format, model } = await parseDocument(document);
    if (format === 'tasklines') for (const task of model.tasks.filter(item => item.recurrence)) await assert.doesNotReject(editDocument(document, task.id, { kind: 'renew' }, TODAY), `${id}: ${task.title}`);
  }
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
        if (!((dateless || id.startsWith('mermaid-')) && kind === 'due')) await assert.doesNotReject(editDocument(document, task.id, { kind, value }, TODAY), `${id}: ${task.title}`);
    }
  }
});
test('every Markdown task in every example can get a note, an assignee and a new part, changing only itself', async () => {
  for (const { id, document } of examples) {
    const { format, model } = await parseDocument(document);
    if (!['tasklines', 'gfm', 'obsidian'].includes(format)) continue;
    for (const task of model.tasks) {
      for (const change of [{ kind: 'note', value: 'Checked by a test.' }, { kind: 'who', value: [...task.assignees, 'tester'] }, ...(format === 'gfm' ? [] : [{ kind: 'status', value: 'active' }, { kind: 'status', value: 'cancelled' }])])
        if (!(change.kind === 'status' && (task.status === change.value || (task.recurrence && change.value !== 'active')))) await assert.doesNotReject(editDocument(document, task.id, change, TODAY), `${id}: ${task.title} ${change.kind}`);
      if (format === 'tasklines') await assert.doesNotReject(addTask(document, { title: 'Added by a test', name: 'added-by-test', under: task.id }), `${id}: under ${task.title}`);
    }
    if (format === 'tasklines') for (const section of model.sections.keys()) await assert.doesNotReject(addTask(document, { title: 'Added by a test', section }), `${id}: section ${section}`);
  }
});
test('random text never breaks a parser, and edits to it are right or refused', async () => {
  let seed = 7; const random = n => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n;
  const bits = ['- [ ] ', '- [x] ', '- [/] ', '  - [ ] ', '\n', '\n\n', '\r\n', 'word', ' ', ' due:2027-01-01', ' due:x', ' done:2027-01-01', ' ^a', ' after:a', ' needs:"a b"', ' "', '![', '](https://e.org/x.png)', '🪚', ' 📅 2027-01-01', ' ✅ 2027-01-01', ' 🆔 q', '(A) ', 'x ', '* TODO ', '** DONE ', 'DEADLINE: <2027-01-01 Fri>', 'CLOSED: [2027-01-01 Fri]', ':PROPERTIES:\n', ':END:\n', ':ID: a\n', '[ ] ', '[@] ', '    ', ' -> 2027-02', ' #p=a', '- ', 'gantt\n', 'A :done, a, 2027-01-01, 3d\n', 'B :after a, 1w\n', 'BEGIN:VCALENDAR\n', 'BEGIN:VTODO\n', 'END:VTODO\n', 'DUE:20270101\n', 'STATUS:COMPLETED\n', 'UID:a\n', 'RELATED-TO:a\n', 'P:', ' @due(2027-01-01)', ' @done', ' @id(a)', ' p:1', ' id:1', '- @ana', '```\n', '# H', '\t', ' \\'];
  let made = 0;
  for (let round = 0; round < 1500; round++) {
    const src = Array.from({ length: 1 + random(24) }, () => bits[random(bits.length)]).join('');
    for (const format of ['auto', 'tasklines', 'gfm', 'obsidian', 'todotxt', 'org', 'taskpaper', 'xit', 'ical', 'mermaid']) {
      const doc = normalize({ src, todo: { format } }), { model } = await parseDocument(doc);
      if (!model.tasks.length) continue;
      const task = model.tasks[random(model.tasks.length)], value = random(2) ? 'done' : 'open';
      try { await editDocument(doc, task.id, random(2) ? { kind: 'status', value } : { kind: 'due', value: '2030-01-01' }, TODAY); made++; } catch (error) { assert.match(error.message, /not made|Repeating|cannot have due dates|needs an end|end date cannot/, JSON.stringify(src)); }
    }
  }
  assert.ok(made > 3000, `only ${made} edits were possible`);
});
test('random text converts to anything without failing', async () => {
  let seed = 11; const random = n => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n;
  const bits = ['- [ ] ', '- [x] ', '  - [/] ', '\n', '\n', 'word', ' due:2027-01-01', ' ^a', ' after:a', ' needs:"a b"', ' ![p](https://e.org/x.png)', '🪚', '(A) ', 'x ', '* TODO ', '[?] ', '- @ana free:Sat', '# H\n', ':', ' @done', ' #t', '"', '\\', ',', '    note\n'];
  for (let round = 0; round < 250; round++) {
    const src = Array.from({ length: 1 + random(24) }, () => bits[random(bits.length)]).join('');
    for (const from of Object.keys(WRITERS)) for (const to of Object.keys(WRITERS)) await assert.doesNotReject(convertDocument(normalize({ src, todo: { format: from } }), to, { today: TODAY }), JSON.stringify([src, from, to]));
  }
});
test('difference finds the smallest replacement', () => {
  for (const [a, b] of [['abc', 'axc'], ['', 'x'], ['aaa', 'aa'], ['🪚x', '🪛x'], ['same', 'same']]) { const change = difference(a, b); assert.equal(applyEdits(a, [change]), b); assert.ok(!/^[\uDC00-\uDFFF]/.test(change.text)); }
});
test('notes, assignees and new tasks on random text are right or refused', async () => {
  let seed = 11; const random = n => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n;
  const bits = ['- [ ] ', '- [x] ', '- [/] ', '  - [ ] ', '1. [ ] ', '\n', '\n\n', '\r\n', 'word', ' ', ' who:ana', ' ^a', ' after:a', '"', '- ', '```\n', '# H', '## S', '\t', '    text', ' \\', '- @ana', '---\n'];
  const notes = ['plain', '- bullet', 'who:x', '# h', '```', 'a "q"'], titles = ['New', 'New who:x', 'New ^b', '- x', '[ ] y', 'z \\'];
  let made = 0;
  for (let round = 0; round < 800; round++) {
    const src = Array.from({ length: 1 + random(16) }, () => bits[random(bits.length)]).join('');
    const doc = normalize({ src, todo: { format: 'tasklines' } }), { model } = await parseDocument(doc);
    const task = model.tasks.length ? model.tasks[random(model.tasks.length)] : null;
    const tries = [() => addTask(doc, { title: titles[random(titles.length)], under: task && random(2) ? task.id : null, section: model.sections.length && random(2) ? random(model.sections.length) : null })];
    if (task) tries.push(() => editDocument(doc, task.id, { kind: 'note', value: notes[random(notes.length)] }, TODAY), () => editDocument(doc, task.id, { kind: 'who', value: random(2) ? ['bo'] : [] }, TODAY));
    for (const attempt of tries) try { await attempt(); made++; } catch (error) { assert.match(error.message, /not made|not added|already used/, JSON.stringify(src)); }
  }
  assert.ok(made > 500, `only ${made} edits were made`);
});
test('every kind of edit is refused when its editor changes anything else, or not enough', async () => {
  const src = '- [ ] A ^a\n- [ ] B ^b\n  a note\n- [ ] C every:1w ^c\n', good = EDITORS.tasklines;
  const asked = { status: [1, 'done'], due: [1, '2027-02-02'], start: [1, '2027-02-02'], after: [1, 'a'], who: [1, ['ann']], note: [1, 'more'], renew: [2] };
  assert.deepEqual(Object.keys(asked).sort(), Object.keys(KINDS).sort());
  const spoil = (find, put) => { const from = src.indexOf(find); return { from, to: from + find.length, text: put }; };
  try {
    for (const [kind, [index, value]] of Object.entries(asked)) {
      EDITORS.tasklines = good; await edit(src, index, kind, value, 'tasklines');
      const title = index === 1 ? 'B' : 'C';
      for (const [bad, why] of [
        [spoil(` ${title} `, ` ${title}${title} `), /would not read back as asked/],
        [spoil(' A ', ' AA '), /changed more than this task/],
      ]) {
        EDITORS.tasklines = (...args) => [...good(...args), bad];
        await assert.rejects(edit(src, index, kind, value, 'tasklines'), why, kind);
      }
      EDITORS.tasklines = () => [];
      await assert.rejects(edit(src, index, kind, value, 'tasklines'), /would not read back as asked/, kind);
    }
  }
  finally { EDITORS.tasklines = good; }
});
