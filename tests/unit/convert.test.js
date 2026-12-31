import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convertDocument, compare, WRITERS } from '../../src/convert/index.js';
import { parseDocument } from '../../src/pipeline.js';
import { normalize } from '../../src/document.js';
import { emptyTask, finishModel } from '../../src/model/task.js';
import { examples } from '../../src/examples.js';
import { FORMATS } from '../../src/formats/registry.js';
const on = { today: '2027-03-05' };
const convert = (src, to, format = 'auto') => convertDocument(normalize({ src, todo: { format } }), to, on);

test('every format can be written', () => { assert.deepEqual(Object.keys(WRITERS).sort(), FORMATS.map(format => format.id).sort()); });
test('every example converts to every format, and tidying it up again loses nothing', async () => {
  for (const { id, document } of examples) for (const to of Object.keys(WRITERS)) {
    const { src, losses } = await convertDocument(document, to, on);
    assert.ok(!losses.some(loss => loss.startsWith('The result has')), `${id} to ${to}`);
    const again = await convertDocument(normalize({ src, todo: { ...document.todo, format: to } }), to, on);
    // Mermaid cannot hold a capability or the like, but what it wrote must be stable.
    assert.deepEqual(again.losses, [], `${id} to ${to} twice: ${again.losses}`);
  }
});
test('Tasklines and iCalendar hold everything the other does', async () => {
  for (const { id, document } of examples.filter(item => item.id.startsWith('tasklines-'))) {
    const ics = await convertDocument(document, 'ical', on);
    assert.deepEqual(ics.losses, [], id);
    assert.deepEqual((await convert(ics.src, 'tasklines', 'ical')).losses, [], id);
  }
});
const FULL = `# Plan

- @ana Ana B can:welding,"big tools" free:Mon-Fri/18:00-20:00,Sat away:2027-03-20 ![me](https://e.org/a.png)

## One

- [/] First ^first start:2027-03-01 due:2027-03-10 every:2w created:2027-01-01 est:90m !high #x/y needs:"big tools" gives:a,b who:ana ![pic](https://e.org/p.png)
  A note.
  - A point
  - [x] Part done:2027-03-02
- [-] Dropped after:first+2d

## Two

- [ ] Ends in a colon:
- [ ] Ends with due\\:soon
`;
test('Tasklines rewrites evidence and reports it when the target cannot store it', async () => {
  const input = '- [x] Ship ref:"https://example.org/pull/12?labels=a,b" ref:62b0528\n- [ ] Literal ref\\:62b0528';
  const tidy = await convert(input, 'tasklines');
  assert.deepEqual(tidy.losses, []);
  assert.match(tidy.src, /ref:"https:\/\/example[.]org\/pull\/12[?]labels=a,b",62b0528/);
  assert.deepEqual((await convert(input, 'gfm')).losses, ['Evidence references (1 task)']);
});
test('losses are named', async () => {
  const losses = async to => (await convert(FULL, to)).losses.map(loss => loss.replace(/ \(.*/, ''));
  assert.deepEqual(await losses('tasklines'), []);
  assert.deepEqual(await losses('ical'), []);
  assert.deepEqual(await losses('gfm'), ['People, and when they are free', '1 in progress task becomes open', '1 cancelled task becomes done', 'Priorities']);
  assert.deepEqual(await losses('obsidian'), ['People, and when they are free']);
  assert.deepEqual(await losses('org'), ['People, and when they are free', 'What tasks wait for', 'Tags', 'Picture descriptions']);
  assert.ok((await losses('todotxt')).includes('Notes')); assert.ok((await losses('mermaid')).includes('Pictures'));
});
test('text that looks like syntax is kept or reported', async () => {
  for (const src of ['- [ ] a #b c', '- [ ] \\#tag', '- [ ] x 2027-01-01', '- [ ] (A) b', '- [ ] [x] c', '- [ ] a -> 2027', '- [ ] a @done', '- [ ] TODO b', '- [ ] !! c', '- [ ] a: b', '- [ ] due:soon', '- [ ] 📅 2027-01-01', '- [ ]', '- [ ] 0', '- [ ] a\n  # not a heading?\n  - b:']) for (const to of Object.keys(WRITERS)) {
    const before = (await parseDocument(normalize({ src, todo: { format: 'tasklines' } }))).model, { src: out, losses } = await convert(src, to, 'tasklines');
    const { model } = await parseDocument(normalize({ src: out, todo: { format: to } }));
    if (!losses.length) assert.deepEqual(model.tasks.map(task => [task.title, task.due, task.status]), before.tasks.map(task => [task.title, task.due, task.status]), `${src} to ${to}`);
  }
  for (const src of ['- [ ] \\#tag', '- [ ] due:soon']) assert.deepEqual((await convert(src, 'tasklines', 'tasklines')).losses, [], src);
});
test('iCalendar lines are folded at 75 bytes and dependencies follow RFC 9253', async () => {
  const { src } = await convert(`- [ ] ${'é🪚'.repeat(60)} ^a\n- [ ] B after:a+3d\n- [ ] C after:a`, 'ical');
  for (const line of src.split('\n')) assert.ok(Buffer.byteLength(line) <= 75, line);
  assert.match(src, /UID:a\n[\s\S]*RELATED-TO;RELTYPE=FINISHTOSTART;GAP=P3D:b\n[\s\S]*UID:b\n/); assert.match(src, /UID:c\n[\s\S]*RELATED-TO;RELTYPE=DEPENDS-ON:a/);
});
test('a lost picture description is reported even when another picture is lost', () => {
  const task = (title, images) => ({ ...emptyTask(), title, images });
  const model = tasks => ({ ...finishModel({ title: '', sections: [], people: [], tasks }) });
  const kept = { url: 'https://e.org/a.png', alt: 'A bench' }, gone = { url: 'https://e.org/b.png', alt: 'A bed' };
  assert.deepEqual(compare(model([task('a', [kept]), task('b', [gone])]), model([task('a', [{ ...kept, alt: '' }]), task('b', [])])),
    ['Pictures (1 task)', 'Picture descriptions (1 task)']);
});
test('headings that appear from nowhere are reported', () => {
  const model = (title, sections) => finishModel({ title, sections, people: [], tasks: sections.map((_, section) => ({ ...emptyTask(), title: `t${section}`, section })) });
  const before = finishModel({ title: 'Plan', sections: [], people: [], tasks: [{ ...emptyTask(), title: 't0' }] });
  assert.deepEqual(compare(before, model('', [{ title: 'Plan' }])), ['Title (it becomes a heading)']);
  assert.deepEqual(compare(before, model('', [{ title: 'Other' }])), ['Title', 'Section headings']);
});
