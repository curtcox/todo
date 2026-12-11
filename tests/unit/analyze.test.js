import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build, named, messages } from './helpers.js';

test('parts inherit what their parent waits for, and its start date', async () => {
  const model = await build('- [ ] A ^a\n- [ ] P after:a\n  - [ ] Part\n- [ ] Q start:2027-04-01\n  - [ ] Q1');
  assert.equal(named(model, 'Part').state, 'blocked'); assert.equal(named(model, 'Q1').state, 'later');
});
test('a lag holds a task until it has passed', async () => {
  const at = async lag => named(await build(`- [x] A ^a done:2027-03-04\n- [ ] B after:a+${lag}`), 'B');
  assert.equal((await at('1d')).state, 'ready');
  const held = await at('1w'); assert.equal(held.state, 'blocked'); assert.equal(held.blockers[0].until, '2027-03-11');
});
test('cancelled work does not block or count', async () => {
  const model = await build('- [-] A ^a\n- [ ] B after:a\n- [ ] P\n  - [x] P1\n  - [-] P2\n- [-] R\n  - [ ] R1');
  assert.equal(named(model, 'B').state, 'ready'); assert.deepEqual(named(model, 'P').progress, { done: 1, total: 1 });
  assert.equal(named(model, 'R1').state, 'cancelled');
});
test('capabilities: people, finished tasks, and gaps', async () => {
  const model = await build('- @ana can:wiring\n- [x] Course gives:sailing\n- [ ] A needs:Wiring\n- [ ] B needs:sailing\n- [ ] C needs:flying');
  assert.equal(named(model, 'A').state, 'ready'); assert.equal(named(model, 'B').state, 'ready'); assert.equal(named(model, 'C').state, 'blocked');
  assert.deepEqual(messages(model), ['warning 5: Nobody and nothing provides “flying”.']);
  assert.deepEqual(messages(await build('- [ ] A needs:flying')), [], 'no capabilities declared, nothing to check');
});
test('loops are reported once, with the path', async () => {
  assert.deepEqual(messages(await build('- [ ] A ^a after:c\n- [ ] B ^b after:a\n- [ ] C ^c after:b')), ['error 1: These tasks wait for each other: A → C → B → A.']);
  assert.match(messages(await build('- [ ] P ^p\n  - [ ] Child after:p'))[0], /wait for each other/);
  assert.match(messages(await build('- [ ] A ^a after:a'))[0], /A → A/);
  assert.deepEqual(messages(await build('- [ ] P ^p\n  - [ ] C1 ^c1\n  - [ ] C2 after:c1\n- [ ] Q after:p')), []);
});
test('a very long chain is fine', async () => {
  const src = Array.from({ length: 3000 }, (_, i) => `- [ ] T${i} ^t${i}${i ? ` after:t${i - 1}` : ''}`).join('\n');
  assert.deepEqual(messages(await build(src)), []);
});
test('contradictions warn', async () => {
  assert.deepEqual(messages(await build('- [x] P\n  - [ ] C\n- [ ] D done:2027-01-01\n- [ ] E start:2027-05-01 due:2027-04-01')).map(text => text.slice(0, 9)), ['warning 1', 'warning 3', 'warning 4']);
});
