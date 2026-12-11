import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build, named, messages } from './helpers.js';
import { examples } from '../../src/examples.js';
import { detect } from '../../src/formats/registry.js';

const source = id => examples.find(item => item.id === id).document.src;
test('examples are detected as the format they are named for, and read cleanly', async () => {
  for (const { id, document } of examples) {
    const format = id.split('-')[0];
    assert.equal(detect(document.src), format, id);
    const model = await build(document.src);
    assert.equal(model.format, format); if (!['tasklines-capabilities', 'tasklines-workload'].includes(id)) assert.deepEqual(messages(model), [], id); else assert.ok(model.diagnostics.length, id);
  }
});
test('the same plan reads the same in every format', async () => {
  const states = model => Object.fromEntries(model.tasks.map(task => [task.title, [task.state, task.dependsOn.map(dep => model.tasks.find(item => item.id === dep.id).title), task.due, model.tasks.find(item => item.id === task.parent)?.title ?? null]]));
  const expected = states(await build(source('gfm-workshop')));
  for (const format of ['obsidian', 'todotxt']) {
    const actual = states(await build(source(`${format}-workshop`)));
    if (format === 'obsidian') expected['Order the timber'][0] = 'active'; else { expected['Order the timber'][0] = 'ready'; actual['Lay the foundation'][0] = 'ready'; }
    assert.deepEqual(actual, expected, format);
  }
});
test('detection', () => {
  for (const [src, format] of [['', 'tasklines'], ['- [ ] a', 'gfm'], ['- [ ] a id:b after:c', 'gfm'], ['- [ ] a due:2027-01-01', 'tasklines'], ['- [/] a', 'tasklines'], ['- @ana\n- [ ] a', 'tasklines'],
    ['- [ ] a 📅 2027-01-01', 'obsidian'], ['Call Mum', 'todotxt'], ['x 2027-01-01 a +b', 'todotxt'], ['# Notes\n\nhello', 'tasklines']]) assert.equal(detect(src), format, src);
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
