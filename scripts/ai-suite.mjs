// Writes ai-suite.json, the evaluation suite for the optional AI. Cases are data;
// site checks name functions in src/ai-type.js. `--check` compares instead.
import fs from 'node:fs/promises';
import { WRITERS, convertDocument } from '../src/convert/index.js';
import { normalize } from '../src/document.js';
const doc = (src, format, todo = {}) => ({ src, todo: { format, layout: 'outline', show: 'all', today: '2027-03-05', weekStart: 1, ...todo } });
const site = (name, expected) => ({ type: 'site', name, ...(expected ? { expected } : {}) });
const plan = async (src, to) => (await convertDocument(normalize(doc(src, 'tasklines')), to, { today: '2027-03-05', stamp: '20270305T000000Z' })).src;
// The same change asked of every format: finish one task.
const before = '- [ ] Buy paint ^paint due:2027-03-08\n- [ ] Paint the fence ^fence due:2027-03-12\n- [ ] Plant roses ^roses due:2027-03-20\n';
const cases = [];
for (const format of Object.keys(WRITERS).sort()) {
  const good = await plan(before.replace('[ ] Paint', '[x] Paint'), format), bad = await plan(before.replace('[ ] Plant', '[x] Plant'), format);
  cases.push({ id: `${format}-done`, kind: 'change', base: doc(await plan(before, format), format), request: 'I have painted the fence.',
    checks: [site('parses'), site('sameFormat'), site('task', { title: 'paint the fence', status: 'done' }), site('keepsOthers', { except: 'paint the fence' })],
    reference: { good: doc(good, format), bad: doc(bad, format) } });
}
const list = '# Party\n\n- [ ] Send invitations ^invite due:2027-03-10\n- [ ] Bake the cake ^cake due:2027-03-19\n';
cases.push(
  { id: 'tasklines-add', kind: 'change', base: doc(list, 'tasklines'), request: 'Add “Order balloons”, due the Monday after next, which has to wait for the invitations.',
    checks: [site('parses'), site('task', { title: 'balloons', due: '2027-03-15', status: 'open' }), site('waits', { title: 'balloons', on: 'invitations' }), site('keepsOthers')],
    reference: { good: doc(`${list}- [ ] Order balloons after:invite due:2027-03-15\n`, 'tasklines'), bad: doc(`${list}- [ ] Order balloons due:2027-03-15\n`, 'tasklines') } },
  { id: 'tasklines-move', kind: 'change', base: doc(list, 'tasklines'), request: 'Push the cake back by two days.',
    checks: [site('parses'), site('task', { title: 'cake', due: '2027-03-21' }), site('keepsOthers', { except: 'cake' }), { type: 'maxChangedRatio', ratio: 0.6 }],
    reference: { good: doc(list.replace('2027-03-19', '2027-03-21'), 'tasklines'), bad: doc(list.replace('2027-03-10', '2027-03-12'), 'tasklines') } },
  { id: 'show-board', kind: 'change', base: doc(list, 'tasklines'), request: 'Show this as a board.',
    checks: [{ type: 'fieldEquals', path: '/todo/layout', value: 'board' }, { type: 'unchangedFields', fields: ['/src', '/todo/today', '/todo/format'] }],
    reference: { good: doc(list, 'tasklines', { layout: 'board' }), bad: doc(list, 'tasklines', { layout: 'board', today: null }) } },
  { id: 'choose-sample', kind: 'decision', question: { type: 'choice', instructions: 'Which sample best matches this request?', criteria: {
    'gfm-basic': 'A plain checklist: keep a simple checklist.', 'tasklines-workload': 'Who has time: compare the work people have with the time they are free.', 'tasklines-graph': 'Sunday roast: see what has to happen before what.' } },
    state: 'Is anyone on my team overbooked this week?', expected: ['tasklines-workload'] },
);
const file = new URL('../ai-suite.json', import.meta.url), text = JSON.stringify({ format: 'fragment-kit-eval-suite', version: 1, app: 'todo', cases }, null, 2) + '\n';
if (process.argv.includes('--check')) {
  if ((await fs.readFile(file, 'utf8').catch(() => '')) !== text) { console.error('ai-suite.json is stale. Run npm run ai:suite.'); process.exitCode = 1; } else console.log('ai-suite.json is current.');
} else { await fs.writeFile(file, text); console.log(`Wrote ai-suite.json (${cases.length} cases).`); }
