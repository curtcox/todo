import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build, named, messages } from './helpers.js';
import { examples } from '../../src/examples.js';

test('the workshop example: states, roll-up and capability blocking', async () => {
  const model = await build(examples.find(item => item.id === 'tasklines-workshop').document.src);
  assert.equal(model.title, 'Garden workshop');
  assert.deepEqual(messages(model), []);
  const state = title => named(model, title).state;
  assert.equal(state('Choose the site'), 'done');
  assert.equal(state('Lay the foundation'), 'ready');
  assert.deepEqual(named(model, 'Lay the foundation').progress, { done: 1, total: 2 });
  assert.equal(state('Order the timber'), 'active'); assert.equal(named(model, 'Order the timber').overdue, true);
  assert.equal(state('Frame the walls'), 'blocked');
  const saw = named(model, 'Install the saw');
  assert.deepEqual(saw.blockers, [{ kind: 'capability', id: named(model, 'Run the cable').id, capability: 'power' }]);
  assert.deepEqual(model.people.map(person => [person.key, person.can, person.free.length]), [['ana', ['carpentry', 'wiring'], 6], ['ben', ['digging'], 2]]);
});
test('every field is read', async () => {
  const model = await build('- [ ] Do it ^a-1 after:b+2d,c start:2027-01-02 due:2027-01-03 created:2027-01-01 needs:"Tile Cutting",x gives:y who:@ana,ben est:30m every:2w !high #garden ![Pic ture](https://e.org/a.png)\n- [x] b ^b done:2027-01-01\n- [ ] c ^c');
  const task = named(model, 'Do it');
  const { key, start, due, created, needs, gives, assignees, estimate, recurrence, priority, tags, images, dependsOn } = task;
  assert.deepEqual({ key, start, due, created, needs, gives, assignees, estimate, recurrence, priority, tags, images, dependsOn }, {
    key: 'a-1', start: '2027-01-02', due: '2027-01-03', created: '2027-01-01', needs: ['tile cutting', 'x'], gives: ['y'], assignees: ['ana', 'ben'],
    estimate: 0.5, recurrence: '2w', priority: 'high', tags: ['garden'], images: [{ url: 'https://e.org/a.png', alt: 'Pic ture' }],
    dependsOn: [{ id: 't1', type: 'FS', lag: 2 }, { id: 't2', type: 'FS', lag: 0 }] });
});
test('fields count only at the end; escapes and unknown words stay text', async () => {
  const model = await build('- [ ] Review the due:diligence report due:2027-03-14\n- [ ] Read due\\:diligence\n- [ ] Paint color:red\n- [ ] Meet at 3:00');
  assert.deepEqual(model.tasks.map(task => task.title), ['Review the due:diligence report', 'Read due:diligence', 'Paint color:red', 'Meet at 3:00']);
  assert.equal(model.tasks[0].due, '2027-03-14'); assert.deepEqual(messages(model), []);
});
test('optional evidence combines repeated fields and preserves legacy text', async () => {
  const model = await build([
    '- [x] Shipped ref:https://example.org/pull/12,62b0528',
    '  ref:"https://example.org/issues/12?labels=a,b" ref:62b0528',
    '- [x] Older decision ref:manual',
    '- [ ] Untrusted ref:javascript:example',
    '- [ ] Literal ref\\:62b0528',
  ].join('\n'));
  assert.deepEqual(model.tasks.map(task => [task.title, task.refs]), [
    ['Shipped', ['https://example.org/pull/12', '62b0528', 'https://example.org/issues/12?labels=a,b']],
    ['Older decision ref:manual', []], ['Untrusted ref:javascript:example', []], ['Literal ref:62b0528', []],
  ]);
  assert.deepEqual(messages(model), []);
  const gfm = await build('- [x] Example ref:62b0528', { format: 'gfm' });
  assert.equal(gfm.tasks[0].title, 'Example ref:62b0528');
  assert.deepEqual((await build('- [x] Example ref:"62b0528"')).tasks[0].refs, ['62b0528']);
});
test('bad values stay in the title and warn', async () => {
  const model = await build('- [ ] A due:tomorrow\n- [ ] B due:2027-02-30\n- [ ] C ![x](http://e.org/x.png)\n- [ ] D est:soon');
  assert.equal(model.tasks[0].title, 'A due:tomorrow'); assert.equal(model.tasks[0].due, null);
  assert.equal(model.diagnostics.length, 4); assert.ok(model.diagnostics.every(item => item.severity === 'warning'));
});
test('nesting, sections, notes, continuation fields and skipped code', async () => {
  const model = await build('---\nx: 1\n---\n# T\n\nintro\n\n## S\n1. [ ] Top\n   ^top due:2027-04-01\n   a note\n   - plain bullet\n     - [ ] Inner\n\t- [X] Tabbed\n```\n- [ ] not a task\n```\n- [-] Gone\n- [?] Not a box');
  assert.deepEqual(model.tasks.map(task => [task.title, task.parent, task.status]), [['Top', null, 'open'], ['Inner', 't0', 'open'], ['Tabbed', 't0', 'done'], ['Gone', null, 'cancelled']]);
  assert.equal(model.tasks[0].key, 'top'); assert.equal(model.tasks[0].due, '2027-04-01');
  assert.equal(model.tasks[0].notes, 'a note\n• plain bullet'); assert.equal(model.sections[0].title, 'S'); assert.equal(model.tasks[0].section, 0);
});
test('duplicate and missing names are reported', async () => {
  const model = await build('- @ana\n- @ana\n- [ ] A ^x\n- [ ] B ^x after:nope who:zed');
  assert.deepEqual(messages(model), ['error 2: “@ana” is declared twice.', 'error 4: The name “x” is already used on line 3.', 'warning 4: No task is named “nope”.', 'info 4: “@zed” is not declared as a person.']);
});
test('availability is read', async () => {
  const { people: [person] } = await build('- @saw The big saw free:Sat-Mon/09:00-12:30,Wed away:2027-03-20..2027-03-28,2027-04-05 can:ripping');
  assert.equal(person.title, 'The big saw');
  assert.deepEqual(person.free.map(item => [item.day, item.hours]), [[5, 3.5], [6, 3.5], [0, 3.5], [2, 8]]);
  assert.deepEqual(person.away, [{ from: '2027-03-20', to: '2027-03-28' }, { from: '2027-04-05', to: '2027-04-05' }]);
});
test('source offsets point at the text', async () => {
  const src = '# T\r\n- [ ] Über 🪚 due:2027-03-14 #x\r\n';
  const { source } = (await build(src)).tasks[0];
  assert.equal(src[source.box], ' '); assert.equal(src.slice(source.fields.due.from, source.fields.due.to), 'due:2027-03-14'); assert.equal(src.slice(source.end), '\r\n');
});
test('a misspelled field warns with what was probably meant', async () => {
  const model = await build('- [ ] Ship du:2027-01-01\n- [ ] Ship Due:2027-01-01\n- @ana cna:wiring\n- [ ] Use set:union\n- [ ] Paint color:red\n- [ ] Read due\\:diligence');
  assert.deepEqual(messages(model), ['warning 1: “du:2027-01-01” is not a field. Did you mean “due:2027-01-01”?',
    'warning 2: “Due:2027-01-01” is not a field. Did you mean “due:2027-01-01”?', 'warning 3: “cna:wiring” is not a field. Did you mean “can:wiring”?']);
  assert.equal(model.tasks[0].title, 'Ship du:2027-01-01'); assert.equal(model.tasks[0].due, null);
});
test('fields hidden by a word that stops reading are reported', async () => {
  const model = await build('- [ ] Publish ^pub afer:cli needs:deploy\n- [ ] Tidy after:pub due:2027-13-01\n- [ ] Plan ^p #x color:red\n- [ ] Fix #12 crash ^c\n- @ops can:deploy');
  assert.deepEqual(messages(model), ['warning 1: “afer:cli” is not a field. Did you mean “after:cli”?', 'warning 1: “^pub” is read as text, because fields stop at “afer:cli”.',
    'warning 2: “due:2027-13-01” is not a date like 2027-03-14, so it is read as text.', 'warning 2: “after:pub” is read as text, because fields stop at “due:2027-13-01”.',
    'warning 3: “^p #x” are read as text, because fields stop at “color:red”.']);
});
test('GitHub and Obsidian lists get the same warnings', async () => {
  assert.deepEqual(messages(await build('- [ ] Ship ib:x', { format: 'gfm' })), ['warning 1: “ib:x” is not a field. Did you mean “id:x”?']);
  assert.deepEqual(messages(await build('- [ ] Ship afer:y 📅 2027-01-01', { format: 'obsidian' })), ['warning 1: “afer:y” is not a field. Did you mean “after:y”?']);
});
test('a list marker indented four columns past its container is code, as on GitHub', async () => {
  const model = await build('- [ ] Top\n    - [ ] Part, four in\n        - [ ] Part of the part\n\n    - [ ] Still a part after a blank line\n- [ ] Next\n      - [ ] Continues Next, not a part\n\n# Code\n\n    - [ ] Indented code\n\t- [ ] Tab-indented code\n');
  assert.deepEqual(model.tasks.map(task => [task.title, task.parent === null ? null : model.tasks.find(item => item.id === task.parent).title]),
    [['Top', null], ['Part, four in', 'Top'], ['Part of the part', 'Part, four in'], ['Still a part after a blank line', 'Top'], ['Next', null]]);
  assert.equal(model.tasks[4].notes, '- [ ] Continues Next, not a part');
});
test('todo.txt warns on a misspelled field anywhere on the line', async () => {
  const model = await build('Call dur:2027-01-01 +home\nFix Due:2027-01-02\nShip aftr:base est:3h\nPay strat:2027-02-01', { format: 'todotxt' });
  assert.deepEqual(messages(model), ['warning 1: “dur:2027-01-01” is not a field. Did you mean “due:2027-01-01”?',
    'warning 2: “Due:2027-01-02” is not a field. Did you mean “due:2027-01-02”?', 'warning 3: “aftr:base” is not a field. Did you mean “after:base”?',
    'warning 4: “strat:2027-02-01” is not a field. Did you mean “start:2027-02-01”?']);
  assert.equal(model.tasks[0].title, 'Call dur:2027-01-01'); assert.equal(model.tasks[0].due, null);
});
test('todo.txt keeps quiet about other tools’ keys, times, links and bad values', async () => {
  const model = await build('Hide h:1 uid:42 di:x pid:7\nMeet at 10:30 tt:2027-01-01\nSee http://e.org/x ftp://e.org\nPlan dur:soon rc:weekly', { format: 'todotxt' });
  assert.deepEqual(messages(model), []);
});
