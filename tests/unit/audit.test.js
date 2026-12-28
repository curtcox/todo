import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { audit, folderOf } from '../../src/audit/index.js';
import { agenda } from '../../src/audit/agenda.js';
import { build } from './helpers.js';
const SCRIPT = new URL('../../scripts/tasklines.mjs', import.meta.url).pathname;
const cli = (args, cwd) => promisify(execFile)(process.execPath, [SCRIPT, ...args], { cwd }).then(({ stdout, stderr }) => ({ code: 0, stdout, stderr }), error => ({ code: error.code, stdout: error.stdout, stderr: error.stderr }));
async function workspace(lists) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'audit-'));
  for (const [name, text] of Object.entries(lists)) { await fs.mkdir(path.dirname(path.join(dir, name)), { recursive: true }); await fs.writeFile(path.join(dir, name), text); }
  return dir;
}
const TODAY = '2027-03-05';
const rules = async (dir, ...args) => JSON.parse((await cli(['audit', '--json', '--today', TODAY, ...args, '.'], dir)).stdout).found.map(item => `${item.dir}:${item.name ?? item.line} ${item.rule}`);

const APP = `# App

- @kit The kit, in ../kit.
- @curt Owner can:decide

- [ ] The kit releases reports (its ^reports) ^ready who:kit #external
- [ ] Add reports ^add after:ready
- [ ] Old thing the kit ships (^old) ^gone who:kit #external
- [ ] The kit ships maps (its ^maps) ^maps-ready who:kit #external
`;
const KIT = '- [x] Reports ^reports done:2027-03-01\n- [ ] Maps ^maps\n';

test('an outside task whose task is finished in the other list is found, archived or not', async () => {
  const dir = await workspace({ 'app/TASKS.md': APP, 'kit/TASKS.md': KIT, 'kit/TASKS-done.md': '- [x] Old ^old done:2027-01-01\n', 'notes/readme.txt': '' });
  assert.deepEqual(await rules(dir), ['app:ready upstream-done', 'app:gone upstream-done']);
});
test('--fix ticks only those, says where it was finished, and frees what waited', async () => {
  const dir = await workspace({ 'app/TASKS.md': APP, 'kit/TASKS.md': KIT });
  assert.match((await cli(['audit', '--fix', '--dry-run', '--today', TODAY, '.'], dir)).stdout, /would tick \^ready/);
  assert.equal(await fs.readFile(path.join(dir, 'app/TASKS.md'), 'utf8'), APP);
  const outcome = await cli(['audit', '--fix', '--today', TODAY, '.'], dir);
  assert.equal(outcome.code, 0, outcome.stderr);
  const after = await fs.readFile(path.join(dir, 'app/TASKS.md'), 'utf8');
  assert.match(after, /\[x\] The kit releases reports .* done:2027-03-05\n {2}Finished in kit as \^reports on 2027-03-01/);
  assert.match(after, /\[ \] The kit ships maps/);
  assert.match((await cli(['show', 'add', 'app/TASKS.md'], dir)).stdout, /State: ready/);
  assert.equal(await fs.readFile(path.join(dir, 'kit/TASKS.md'), 'utf8'), KIT);
});
test('an outside task is told apart from one whose list cannot be found', async () => {
  const dir = await workspace({ 'app/TASKS.md': '- @curt\n\n- [ ] The kit releases it (its ^reports) ^ready who:kit #external\n- [ ] A vendor replies ^vendor who:acme #external\n', 'kit/TASKS.md': KIT });
  assert.deepEqual(await rules(dir), ['app:ready no-list']);
});

const one = async (src, extra = {}) => audit([{ dir: 'a', file: 'TASKS.md', model: await build(src, { format: 'tasklines', today: TODAY }), archived: new Map(), ...extra }], { all: true }).map(item => `${item.name ?? item.line} ${item.rule}`);
test('answered and postponed decisions are found until they are ticked, dated or say what is left', async () => {
  assert.deepEqual(await one(`- @curt Owner can:decide

- [ ] Which? ^a needs:decide
  Curt chose the second.
- [ ] Which? ^b needs:decide
  Owner 2027-03-01 (asked in session): the second.
  Left: say it in the docs.
- [ ] Zones ^c needs:decide
  2027-03-01: Curt chose to keep circles for now.
- [ ] Zones too ^d needs:decide start:2027-06-01
  2027-03-01: Curt chose to keep circles for now.
- [ ] Open one ^e needs:decide
  Suggested: the first.
- [ ] Bindings ^f needs:decide
  Equation selection and deferred binding.
- [ ] Sign in on production ^g
  Signed-in check explicitly deferred by the owner.
`), ['a decided', 'a vague-title', 'b vague-title', 'c not-now', 'g not-now']);
});
test('an outside task that names several waits for the last of them', async () => {
  const dir = await workspace({ 'app/TASKS.md': '- @kit The kit, in ../kit\n\n- [ ] The kit has both (its ^reports and ^maps) ^both who:kit #external\n', 'kit/TASKS.md': KIT });
  assert.deepEqual(await rules(dir), []);
  await fs.writeFile(path.join(dir, 'kit/TASKS.md'), KIT.replace('[ ] Maps', '[x] Maps'));
  assert.deepEqual(await rules(dir), ['app:both upstream-done']);
});
test('a wait told only in notes is found, but not one with a dependency or about the product', async () => {
  assert.deepEqual(await one(`- [ ] Record ^rec
- [ ] Listen ^a
  The old audio is long; wait for ^rec.
- [ ] Listen again ^b after:rec
  Waits for ^rec.
- [ ] Prices ^c
  Wait for a full month of data.
- [ ] Deletion ^d
  Shown on the web; it waits until the person has left.
- [x] Old ^old
- [ ] After old ^e
  Waits for ^old.
`), ['a hidden-wait', 'c hidden-wait']);
});
test('finished parts, idle and unclaimed work, and unclear words are found', async () => {
  const src = `- [ ] Whole ^whole
  - [x] Part ^part
- [ ] Rest ^rest
  - [x] Part ^rest-part
  **Left**: the drill
- [ ] Use the package ^use
  - [x] It is published ^published #external
- [/] Nobody has it ^nobody
- [/] Parked ^parked who:curt
  Remaining (owner): the key
- [/] Fresh ^fresh who:claude
- [ ] iOS and more ^m1
  - [ ] iOS ^i1
- [ ] Web and more ^m2
  - [ ] iOS ^i2
- [ ] Owner's steps (see notes) who:curt
- [x] Budget ^budget
  Recorded /year loss budget.
`;
  assert.deepEqual(await one(src), ['whole parts-done', 'nobody unclaimed', 'parked parked', '16 vague-title', '16 no-name', 'budget damaged']);
  const aged = await one(src, { ages: new Map([[9, 1], [11, 12]]) });
  assert.ok(aged.includes('fresh parked') && !aged.includes('parked parked'), aged.join());
});
test('agenda ranks one person’s work by what it holds up, across lists', async () => {
  const list = async (dir, src) => ({ dir, file: `${dir}/TASKS.md`, model: await build(src, { format: 'tasklines', today: TODAY }), archived: new Map() });
  const items = agenda([await list('app', `- @kit The kit, in ../kit
- @curt can:ops,secrets

- [ ] Small ^small who:curt needs:ops
- [ ] Key ^key who:curt needs:secrets
- [ ] Deploy ^deploy who:curt after:key
- [ ] The kit decides (its ^choose) ^wait who:kit #external
- [ ] Use it ^use after:wait
- [ ] Not mine ^other who:claude
`), await list('kit', '- @curt can:decide\n\n- [ ] Choose ^choose who:curt needs:decide\n')], 'curt');
  assert.deepEqual(items.map(item => [item.dir, item.name, item.kind, item.frees, item.dirs.join()]), [['kit', 'choose', 'decide', 2, 'app'], ['app', 'key', 'setup', 1, ''], ['app', 'small', 'setup', 0, '']]);
});
test('defer puts a task off by date or behind another, and releases it', async () => {
  const dir = await workspace({ 'TASKS.md': '- [ ] First ^first\n- [/] Choose ^choose who:curt after:first\n- [ ] Z ^z\n- [x] Old ^old\n' }), read = () => fs.readFile(path.join(dir, 'TASKS.md'), 'utf8');
  assert.equal((await cli(['defer', 'choose', '--until', '2027-06-01', '--note', 'Not now.', '--today', TODAY], dir)).code, 0);
  assert.match(await read(), /- \[ \] Choose \^choose who:curt after:first start:2027-06-01\n {2}Not now\.\n/);
  assert.equal((await cli(['defer', 'choose', '--after', '^z', '--today', TODAY], dir)).code, 0);
  assert.match(await read(), /start:2027-06-01 after:z\n/);
  for (const [args, code] of [[['--until', '2027-01-01'], 1], [['--after', 'old'], 1], [['--after', 'nope'], 1], [['--after', 'choose'], 1], [[], 2], [['--until', '2027-06-02', '--after', 'z'], 2]]) assert.equal((await cli(['defer', 'choose', ...args, '--today', TODAY], dir)).code, code, args.join(' '));
  assert.equal((await cli(['defer', 'first', '--after', 'choose', '--today', TODAY], dir)).code, 1, 'a cycle is refused');
});
test('audit and agenda say when there is nothing to read', async () => {
  const dir = await workspace({ 'x.txt': '' });
  assert.equal((await cli(['audit', '.'], dir)).code, 1);
  assert.equal((await cli(['agenda', '.'], dir)).code, 2);
  assert.equal(folderOf({ title: 'DBA, in ../device-based-auth' }), 'device-based-auth');
});
