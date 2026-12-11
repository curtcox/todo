import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build, messages, named } from './helpers.js';
import { freeHours } from '../../src/analyze/people.js';
import { layoutGraph } from '../../src/analyze/graph.js';

const person = async line => (await build(`- @p ${line}\n- [ ] x`)).people[0];
test('free hours count the stated days, minus time away', async () => {
  assert.equal(freeHours(await person('free:Mon-Fri/18:00-20:00'), '2027-03-01', '2027-03-07'), 10);
  assert.equal(freeHours(await person('free:Mon-Fri/18:00-20:00 away:2027-03-02..2027-03-03'), '2027-03-01', '2027-03-07'), 6);
  assert.equal(freeHours(await person('can:x'), '2027-03-01', '2027-03-07'), null);
  assert.equal(freeHours(await person('free:Mon/18:00-20:00'), '2027-03-09', '2027-03-08'), 0);
});
test('warns of too much work, no free time and missing skills', async () => {
  const over = messages(await build('- @ben free:Sat-Sun/10:00-16:00\n- [ ] Pack who:ben est:20h due:2027-03-14'));
  assert.deepEqual(over, [], 'two weekends give 24 h');
  assert.match(messages(await build('- @ben free:Sat/10:00-16:00\n- [ ] Pack who:ben est:20h due:2027-03-14')).join(), /@ben has 20 h of work due by 2027-03-14 but only 12 h free/);
  assert.match(messages(await build('- @ben free:Sat/10:00-16:00 away:2027-03-01..2027-04-01\n- [ ] Pack who:ben est:1h due:2027-03-14')).join(), /@ben is not free before “Pack” is due/);
  assert.match(messages(await build('- @ben can:digging\n- @ana can:wiring\n- [ ] Cable who:ben needs:wiring')).join(), /needs wiring, which @ben cannot do \(@ana can\)/);
  assert.match(messages(await build('- @ana can:wiring free:Sun/10:00-11:00\n- [ ] Cable needs:wiring due:2027-03-06')).join(), /Nobody who can do wiring is free/);
});
test('unknown availability never warns', async () => {
  assert.deepEqual(messages(await build('- @ben can:digging\n- [ ] Dig who:ben est:500h due:2027-03-06')), []);
});
test('workload weeks', async () => {
  const model = await build('- @ana free:Mon-Fri/18:00-20:00\n- @bo\n- [ ] Late who:ana est:1h due:2027-02-01\n- [ ] Shared who:ana,bo est:4h due:2027-03-10\n- [ ] Some day who:ana est:3h\n- [ ] Nobody est:1h');
  const [ana, bo] = model.workload;
  assert.deepEqual(ana.weeks.slice(0, 2).map(week => [week.from, week.work, week.free]), [['2027-03-01', 1, 2], ['2027-03-08', 2, 10]]);
  assert.equal(ana.undated, 3); assert.equal(bo.known, false); assert.equal(bo.weeks[1].work, 2); assert.equal(bo.weeks[1].free, null); assert.equal(model.unassigned, 1);
});
test('an estimate on a parent is not added to its parts', async () => {
  const model = await build('- @ana\n- [ ] P who:ana est:9h\n  - [ ] A est:2h\n  - [ ] B est:3h');
  assert.equal(model.workload[0].undated, 5);
});
test('the graph puts everything after what it waits for, without overlaps', async () => {
  const model = await build('- [ ] A ^a gives:x\n- [ ] B ^b after:a\n- [ ] C ^c after:a\n- [ ] D after:b,c,a\n- [ ] E needs:x\n- [ ] Alone', { layout: 'graph' });
  const { graph } = model, place = title => graph.nodes.find(node => node.id === named(model, title).id);
  assert.equal(graph.alone, 1); assert.equal(graph.nodes.length, 5);
  for (const edge of graph.edges) assert.ok(graph.nodes.find(node => node.id === edge.from).x < graph.nodes.find(node => node.id === edge.to).x);
  assert.equal(graph.edges.filter(edge => edge.kind === 'capability').length, 1);
  for (const a of graph.nodes) for (const b of graph.nodes) if (a !== b) assert.ok(a.x !== b.x || Math.abs(a.y - b.y) >= graph.node.height);
  assert.ok(place('D').x > place('B').x);
});
test('the graph survives loops, long chains and too many tasks', async () => {
  const loop = await build('- [ ] A ^a after:b\n- [ ] B ^b after:a', { layout: 'graph' });
  assert.equal(loop.graph.edges.filter(edge => edge.back).length, 1);
  const chain = n => Array.from({ length: n }, (_, i) => `- [ ] T${i} ^t${i}${i ? ` after:t${i - 1}` : ''}`).join('\n');
  const long = await build(chain(400), { layout: 'graph' });
  assert.equal(long.graph.nodes.length, 400);
  assert.equal((await build(chain(401), { layout: 'graph' })).graph.tooMany, 401);
  assert.deepEqual(layoutGraph([]).nodes, []);
});
test('every number in a graph is finite', async () => {
  const { graph } = await build('- [ ] A ^a\n- [ ] B ^b after:a\n- [ ] C ^c after:b\n- [ ] D after:a,c', { layout: 'graph' });
  for (const value of [graph.width, graph.height, ...graph.nodes.flatMap(node => [node.x, node.y]), ...graph.edges.flatMap(edge => edge.points.flat())]) assert.ok(Number.isFinite(value));
});
