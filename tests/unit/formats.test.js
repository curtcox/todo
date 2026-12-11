import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build, named, messages } from './helpers.js';
import { examples } from '../../src/examples.js';
import { lastDay } from '../../src/formats/xit/parse.js';
import { detect } from '../../src/formats/registry.js';

const source = id => examples.find(item => item.id === id).document.src;
test('examples are detected as the format they are named for, and read cleanly', async () => {
  for (const { id, document } of examples) {
    const format = id.split('-')[0];
    assert.equal(detect(document.src), format, id);
    const model = await build(document.src);
    assert.equal(model.format, format); if (!['tasklines-problems', 'tasklines-capabilities', 'tasklines-workload'].includes(id)) assert.deepEqual(messages(model), [], id); else assert.ok(model.diagnostics.length, id);
  }
});
test('the same plan reads the same in every format', async () => {
  const states = model => Object.fromEntries(model.tasks.filter(task => task.title !== 'Paint it green or blue?' && task.state !== 'cancelled').map(task => [task.title, [task.state, task.dependsOn.map(dep => model.tasks.find(item => item.id === dep.id).title), task.due, model.tasks.find(item => item.id === task.parent)?.title ?? null]]));
  for (const format of ['obsidian', 'todotxt', 'org', 'taskpaper', 'xit', 'ical']) {
    const expected = states(await build(source('gfm-workshop'))), model = await build(source(`${format}-workshop`)), actual = states(model);
    if (['obsidian', 'org', 'xit', 'ical'].includes(format)) expected['Order the timber'][0] = 'active';
    if (format === 'todotxt') expected['Lay the foundation'][0] = 'blocked'; // p: makes a parent wait
    assert.deepEqual(actual, expected, format);
    if (format !== 'obsidian') assert.equal(named(model, 'Pour the slab').images.length, 1, format);
  }
});
test('detection', () => {
  for (const [src, format] of [['', 'tasklines'], ['- [ ] a', 'gfm'], ['- [ ] a id:b after:c', 'gfm'], ['- [ ] a due:2027-01-01', 'tasklines'], ['- [/] a', 'tasklines'], ['- @ana\n- [ ] a', 'tasklines'],
    ['- [ ] a 📅 2027-01-01', 'obsidian'], ['Call Mum', 'todotxt'], ['x 2027-01-01 a +b', 'todotxt'], ['# Notes\n\nhello', 'tasklines'], ['* TODO a', 'org'], ['* Todo list\n* milk', 'tasklines'], ['#+title: x', 'org'], ['Home:\n\t- a', 'taskpaper'], ['- a @done', 'taskpaper'], ['- @ana can:x', 'tasklines'], ['[ ] a', 'xit'], ['[x](http://e.org) b', 'todotxt'], ['T\n[@] a -> 2027', 'xit']]) assert.equal(detect(src), format, src);
});
test('GitHub checklists know only two boxes', async () => {
  const model = await build('- [ ] a\n- [X] b\n- [/] c', { format: 'gfm' });
  assert.deepEqual(model.tasks.map(task => task.status), ['open', 'done']);
});
test('every Obsidian field', async () => {
  const model = await build('- [ ] Do #work thing 🔺 🔁 every 2 weeks, when done 🆔 abc ⛔ x1,y2 ➕ 2027-01-01 🛫 2027-01-02 ⏳ 2027-01-03 📅 2027-01-04 🏁 delete ^block\n- [x] X 🆔 x1 ✅ 2027-01-01\n- [-] Y 🆔 y2 ❌ 2027-01-01\n- [ ] Z ⏳️ 2027-04-01');
  const { title, priority, recurrence, key, dependsOn, created, start, due } = model.tasks[0];
  assert.deepEqual({ title, priority, recurrence, key, created, start, due, deps: dependsOn.length }, { title: 'Do #work thing', priority: 'highest', recurrence: 'every 2 weeks, when done', key: 'abc', created: '2027-01-01', start: '2027-01-02', due: '2027-01-04', deps: 2 });
  assert.equal(model.tasks[1].done, '2027-01-01'); assert.equal(model.tasks[3].start, '2027-04-01'); assert.deepEqual(messages(model), []);
});
test('todo.txt priorities, dates, tags and topydo parents', async () => {
  const model = await build('(B) 2027-01-01 Call Mum +family @phone due:2027-01-09 see http://e.org/x\nx 2027-01-03 2027-01-02 Done pri:A\nx Plain\nxylophone\nPart p:1\nWhole id:1\nBad due:soon', { format: 'todotxt' });
  const [call, done, plain, word, part, whole, bad] = model.tasks;
  assert.deepEqual([call.title, call.priority, call.created, call.due, call.tags], ['Call Mum see http://e.org/x', 'B', '2027-01-01', '2027-01-09', ['+family', '@phone']]);
  assert.deepEqual([done.status, done.done, done.created, done.priority], ['done', '2027-01-03', '2027-01-02', 'A']);
  assert.equal(plain.status, 'done'); assert.equal(word.status, 'open');
  assert.equal(part.parent, whole.id); assert.equal(whole.state, 'blocked'); assert.equal(part.state, 'ready');
  assert.equal(bad.title, 'Bad due:soon'); assert.equal(model.diagnostics.length, 1);
});
test('a task cannot be its own ancestor', async () => {
  const model = await build('A id:a p:b\nB id:b p:a', { format: 'todotxt' });
  assert.match(messages(model).join(), /part of itself/); assert.ok(named(model, 'A'));
});

test('Org: keywords, planning, properties, checkboxes and what is skipped', async () => {
  const model = await build(`#+TITLE: T
#+TODO: TODO(t) STARTED(s!) | DONE(d) CANCELLED
* Work
** STARTED [#A] Ship [1/2] [[https://e.org][notes]] :x:y:
   SCHEDULED: <2027-03-01 Mon 10:00> DEADLINE: <2027-03-14 Sun +1w -3d>
   :PROPERTIES:
   :ORDERED: t
   :ID: 4f-a b
   :Effort: 1:30
   :NEEDS: welding, Big tools
   :END:
   :LOGBOOK:
   - [ ] not a task
   :END:
   A note.
   #+begin_src
   - [ ] nor this
   #+end_src
   - [ ] one
     more of one
   - [X] two
     1. [-] part
*** TODO First
*** TODO Second
** CANCELLED Gone
** NEXT is only a title
* COMMENT hidden
** TODO hidden too
* TODO
`);
  const ship = model.tasks[0];
  assert.deepEqual([ship.title, ship.status, ship.priority, ship.tags, ship.start, ship.due, ship.recurrence, ship.estimate, ship.needs, ship.notes, ship.key],
    ['Ship [notes](https://e.org)', 'active', 'A', ['x', 'y'], '2027-03-01', '2027-03-14', '+1w', 1.5, ['welding', 'big tools'], 'A note.', '4f-a b']);
  assert.deepEqual(model.tasks.map(task => [task.title, task.status]).slice(1), [['one', 'open'], ['two', 'done'], ['part', 'active'], ['First', 'open'], ['Second', 'open'], ['Gone', 'cancelled'], ['', 'open']]);
  assert.equal(named(model, 'one').notes, 'more of one'); assert.equal(named(model, 'part').parent, named(model, 'two').id);
  assert.deepEqual(named(model, 'Second').dependsOn.map(dep => dep.id), [named(model, 'First').id]);
  assert.deepEqual(model.sections.map(section => section.title), ['Work', 'NEXT is only a title']); assert.equal(model.title, 'T');
});
test('Org: planning counts only right after a headline, and odd blockers warn', async () => {
  const model = await build('* TODO A\n\nDEADLINE: <2027-03-14 Sun>\n* TODO B\nDEADLINE: <2027-02-30 Tue>\n:PROPERTIES:\n:BLOCKER: previous-sibling\n:END:');
  assert.equal(model.tasks[0].due, null); assert.equal(model.tasks[1].due, null);
  assert.match(messages(model).join(), /not a real date.*Only the BLOCKER form/);
});
test('TaskPaper: projects, tags and notes', async () => {
  const model = await build('Home:\n\t- Paint @due(2027-03-09 14:00) @done(2027-03-04) @x(y) the fence\n\t\tA note\n\t- Two @id(t) @priority(1) me@e.org\n\t\t- part\n\tSub: @after(t)\n\t\t- inner @done\n- loose @due(soon) @cancelled');
  assert.deepEqual(model.sections.map(section => section.title), ['Home']);
  const [paint, two, part, sub, inner, loose] = model.tasks;
  assert.deepEqual([paint.title, paint.due, paint.done, paint.status, paint.tags, paint.notes], ['Paint the fence', '2027-03-09', '2027-03-04', 'done', ['@x(y)'], 'A note']);
  assert.equal(two.title, 'Two me@e.org'); assert.equal(part.parent, two.id); assert.equal(inner.parent, sub.id); assert.equal(inner.status, 'done'); assert.equal(sub.state, 'blocked');
  assert.equal(loose.status, 'cancelled'); assert.equal(loose.section, null); assert.equal(model.diagnostics.length, 1);
});
test('[x]it!: boxes, priorities, tags and continued lines', async () => {
  const model = await build('Group\n[ ] ..!! Hey #There -> 2027-02-31 -> 2027/03 now #id=a\n    more #tail\n[@] .. go #after=a\n\n[?] q\n[~] n\n [ ] not an item\n[ ]!bad\n[x]');
  assert.deepEqual(model.tasks.map(task => task.status), ['open', 'active', 'question', 'cancelled', 'done']);
  const [hey, go, q] = model.tasks;
  assert.deepEqual([hey.title, hey.priority, hey.due, hey.tags], ['Hey #There -> 2027-02-31 now more', '!!', '2027-03-31', ['there', 'tail']]);
  assert.equal(go.priority, null); assert.equal(go.section, 0); assert.equal(q.section, null); assert.deepEqual(q.blockers, [{ kind: 'question' }]);
});
test('[x]it! periods end on their last day', () => {
  for (const [text, date] of [['2027', '2027-12-31'], ['2028-02', '2028-02-29'], ['2027-Q1', '2027-03-31'], ['2027-W10', '2027-03-14'], ['2026-W53', '2027-01-03'], ['2027-W53', null], ['2027-W00', null], ['2027-13', null], ['2027-Q5', null], ['2027-02-30', null]]) assert.equal(lastDay(text), date, text);
});

test('Mermaid: dates are worked out as Mermaid does', async () => {
  const model = await build('---\ntitle: T\n---\ngantt\n  dateFormat YYYY-MM-DD\n  %% note\n  excludes weekends\n  section S\n  A :done, crit, a, 2027-03-01, 3d\n  B :active, b, after a, 1w\n  C :2d\n  D :milestone, after a b, 0d\n  E :e, 2027-04-01, 2027-04-03\n  F :2027-01-01, until e\n  G :2027-01-31, 1M\n  H :nope, 3x\n  broken');
  assert.deepEqual(model.tasks.map(task => [task.title, task.status, task.start, task.due]), [['A', 'done', '2027-03-01', '2027-03-03'], ['B', 'active', '2027-03-04', '2027-03-10'], ['C', 'open', '2027-03-11', '2027-03-12'],
    ['D', 'open', null, '2027-03-11'], ['E', 'open', '2027-04-01', '2027-04-02'], ['F', 'open', '2027-01-01', '2027-03-31'], ['G', 'open', '2027-01-31', model.tasks[6].due], ['H', 'open', null, null]]);
  assert.equal(model.title, 'T'); assert.equal(model.format, 'mermaid'); assert.equal(model.tasks[0].priority, 'high'); assert.deepEqual(named(model, 'D').dependsOn.length, 2);
  assert.equal(model.diagnostics.length, 4);
});
test('Mermaid: inclusive ends, loops and long chains', async () => {
  assert.equal((await build('gantt\ninclusiveEndDates\nA :2027-03-01, 2027-03-03')).tasks[0].due, '2027-03-03');
  assert.equal((await build('gantt\nA :a, after b, 1d\nB :b, after a, 1d')).tasks[0].start, null);
  const chain = await build('gantt\nT0 :t0, 2027-01-01, 1d\n' + Array.from({ length: 1500 }, (_, i) => `T${i + 1} :t${i + 1}, after t${i}, 1d`).join('\n'));
  assert.equal(chain.tasks.at(-1).start, '2031-02-09');
});
test('iCalendar: to-dos and availability', async () => {
  const model = await build(['BEGIN:VCALENDAR', 'X-WR-CALNAME:My\\, list', 'BEGIN:VTODO', 'UID:a', 'SUMMARY:Long', '  title\; here', 'STATUS:IN-PROCESS', 'DUE;TZID="Europe/Paris":20270314T100000', 'DTSTART;VALUE=DATE:20270301', 'PRIORITY:1', 'CATEGORIES:x,y\\,z', 'DESCRIPTION:one\\ntwo', 'RRULE:FREQ=WEEKLY', 'ESTIMATED-DURATION:PT1H30M', 'ATTENDEE;CN="Ana B":mailto:ana@example.org', 'IMAGE;VALUE=URI:https://e.org/x.png', 'RELATED-TO;RELTYPE=FINISHTOSTART;GAP=P2D:b', 'BEGIN:VALARM', 'SUMMARY:no', 'END:VALARM', 'END:VTODO',
    'BEGIN:VTODO', 'UID:b', 'SUMMARY:B', 'COMPLETED:20270302T120000Z', 'RELATED-TO:a', 'END:VTODO', 'BEGIN:VTODO', 'UID:c', 'SUMMARY:C', 'PERCENT-COMPLETE:40', 'DTSTART;VALUE=DATE:20270301', 'DURATION:P2D', 'RELATED-TO;RELTYPE=DEPENDS-ON:a', 'RELATED-TO;RELTYPE=DEPENDS-ON:gone', 'END:VTODO', 'BEGIN:VEVENT', 'SUMMARY:E', 'END:VEVENT',
    'BEGIN:VAVAILABILITY', 'ORGANIZER;CN=ana:mailto:ana@example.org', 'BEGIN:AVAILABLE', 'DTSTART:20270301T090000', 'DTEND:20270301T120000', 'RRULE:FREQ=WEEKLY;BYDAY=MO,TU', 'END:AVAILABLE', 'END:VAVAILABILITY', 'END:VCALENDAR'].join('\r\n'));
  const [a, b, c] = model.tasks;
  assert.deepEqual([model.title, a.title, a.status, a.due, a.start, a.priority, a.tags, a.notes, a.recurrence, a.estimate, a.assignees, a.images.length], ['My, list', 'Long title; here', 'active', '2027-03-14', '2027-03-01', 'high', ['x', 'y,z'], 'one\ntwo', 'FREQ=WEEKLY', 1.5, ['Ana B'], 1]);
  assert.deepEqual([b.status, b.done, b.parent, b.dependsOn], ['done', '2027-03-02', a.id, [{ id: a.id, type: 'FS', lag: 2 }]]);
  assert.deepEqual([c.status, c.due, c.dependsOn.length], ['active', '2027-03-02', 1]);
  assert.deepEqual(model.people[0].free.map(slot => [slot.day, slot.hours]), [[0, 3], [1, 3]]);
  assert.match(messages(model).join(), /UID|named “gone”/); assert.match(messages(model).join(), /1 calendar entry that is not a task/);
});
