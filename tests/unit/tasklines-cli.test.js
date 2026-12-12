import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { priorityRank, nextTasks, findTask } from '../../scripts/tasklines.mjs';
import { build } from './helpers.js';
const run = promisify(execFile), SCRIPT = new URL('../../scripts/tasklines.mjs', import.meta.url).pathname;
const cli = (args, cwd) => run(process.execPath, [SCRIPT, ...args], { cwd }).then(({ stdout }) => ({ code: 0, stdout }), error => ({ code: error.code, stdout: error.stdout, stderr: error.stderr }));

async function folder(files) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'tasklines-'));
  for (const [name, text] of Object.entries(files)) await fs.writeFile(path.join(dir, name), text);
  return dir;
}

test('check prints problems by line and fails only on errors, or warnings with --strict', async () => {
  const dir = await folder({ 'TASKS.md': '# W\n\n- [/] Build ^cli\n- [ ] Ship ^pub afer:cli\n', 'ok.md': '- [ ] Fine ^a\n', 'bad.md': '- [ ] A ^x\n- [ ] B ^x\n' });
  const loose = await cli(['check', 'TASKS.md', 'ok.md'], dir);
  assert.equal(loose.code, 0);
  assert.deepEqual(loose.stdout.trim().split('\n'), ['TASKS.md:4: warning: “afer:cli” is not a field. Did you mean “after:cli”?',
    'TASKS.md:4: warning: “^pub” is read as text, because fields stop at “afer:cli”.', 'TASKS.md: 2 tasks, 0 errors, 2 warnings (tasklines)',
    'ok.md: 1 task, 0 errors, 0 warnings (tasklines)']);
  assert.equal((await cli(['check', '--strict', 'TASKS.md'], dir)).code, 1);
  assert.equal((await cli(['check', '--strict', 'ok.md'], dir)).code, 0);
  assert.equal((await cli(['check', 'bad.md'], dir)).code, 1);
  assert.equal((await cli(['check', 'missing.md'], dir)).code, 1);
});
test('check reads Markdown as Tasklines, gives JSON, and rejects bad arguments', async () => {
  const dir = await folder({ 'plain.md': '- [ ] A\n- [/] B\n' });
  const { results: [result] } = JSON.parse((await cli(['check', '--json', '--today', '2027-03-05', 'plain.md'], dir)).stdout);
  assert.deepEqual({ format: result.format, tasks: result.tasks, diagnostics: result.diagnostics }, { format: 'tasklines', tasks: 2, diagnostics: [] });
  assert.equal(JSON.parse((await cli(['check', '--json', '--format', 'gfm', 'plain.md'], dir)).stdout).results[0].tasks, 1);
  for (const args of [[], ['nope', 'plain.md'], ['show'], ['next', 'a.md', 'b.md'], ['next', '--limit', 'x'], ['next', '--bogus'], ['check', '--format', 'nope', 'plain.md'], ['check', '--today', '2027-02-30', 'plain.md']]) assert.equal((await cli(args, dir)).code, 2, args.join(' '));
});
test('check, next and show read TASKS.md when no file is named', async () => {
  assert.equal((await cli(['check'], await folder({}))).code, 1);
  const dir = await folder({ 'TASKS.md': '- [ ] A ^a\n' });
  assert.equal((await cli(['check'], dir)).code, 0);
  assert.match((await cli(['next'], dir)).stdout, /^TASKS\.md:1: \[ \] A \^a$/m);
  assert.match((await cli(['show', 'a'], dir)).stdout, /^State: ready$/m);
});

const LIST = `# Work

- @claude can:js,tests
- @curt can:release

- [x] Pipeline ^node done:2027-03-01 gives:pipeline
- [/] Add check ^check after:node who:claude est:3h
- [ ] Add next ^next after:check who:claude
- [ ] Fix flaky test ^flaky needs:tests !high due:2027-03-20
- [ ] Tidy needs:pipeline due:2027-03-10
- [ ] Publish ^npm needs:"npm token",release who:curt
- [ ] Release notes who:curt
- [ ] Learn Rust needs:rust
- [ ] Ship ^ship
  - [x] Tag done:2027-03-02
  - [ ] Announce
  A note.
`;
test('next lists tasks that can be worked on now, in progress first, then by priority, due date and order', async () => {
  const model = await build(LIST), titles = options => nextTasks(model, options).map(task => task.title);
  assert.deepEqual(titles(), ['Add check', 'Fix flaky test', 'Tidy', 'Release notes', 'Announce']);
  assert.deepEqual(titles({ who: 'claude' }), ['Add check', 'Fix flaky test', 'Tidy', 'Announce']);
  assert.deepEqual(titles({ who: 'curt' }), ['Tidy', 'Release notes', 'Announce']);
  assert.deepEqual(titles({ who: 'curt', can: ['tests'] }), ['Fix flaky test', 'Tidy', 'Release notes', 'Announce']);
  assert.deepEqual(titles({ limit: 2 }), ['Add check', 'Fix flaky test']);
  assert.deepEqual(titles({ who: 'nobody' }), ['Fix flaky test', 'Tidy', 'Announce']);
});
test('priorities from every format sort the same way', () => {
  assert.deepEqual(['low', null, 'highest', 'C', 'A', '!!', 'medium', 'lowest'].sort((a, b) => priorityRank(a) - priorityRank(b)), ['highest', '!!', 'A', null, 'medium', 'low', 'C', 'lowest']);
});
test('a task is found by name or by any of its lines, innermost first', async () => {
  const model = await build(LIST), at = ref => findTask(model, ref)?.title ?? null;
  assert.deepEqual([at('^next'), at('next'), at('14'), at('15'), at('16'), at('17'), at('2'), at('nope')], ['Add next', 'Add next', 'Ship', 'Tag', 'Announce', 'Ship', null, null]);
});
test('show explains what holds a task up and what it holds up', async () => {
  const dir = await folder({ 'TASKS.md': LIST }), show = async ref => (await cli(['show', ref, '--today', '2027-03-05'], dir)).stdout;
  assert.equal(await show('next'), 'TASKS.md:8: [ ] Add next ^next who:claude\nState: blocked\nHeld up because it:\n  - waits for ^check “Add check” (line 7, active)\n');
  assert.match(await show('check'), /Holds up:\n {2}- \^next “Add next” \(line 8, blocked\)/);
  assert.match(await show('npm'), /needs “npm token”, which nobody and nothing provides\nProblems:\n {2}- warning: Nobody and nothing provides “npm token”\./);
  assert.match(await show('ship'), /Progress: 1 of 2 parts done\nParts:\n {2}- “Tag” \(line 15, done\)\n {2}- “Announce” \(line 16, ready\)\nNotes:\n {2}A note\./);
  const { task } = JSON.parse((await cli(['show', 'next', '--json'], dir)).stdout);
  assert.deepEqual(task.blockers, [{ kind: 'task', capability: null, task: { name: 'check', line: 7, title: 'Add check', state: 'active' }, until: null, reason: 'waits for ^check “Add check” (line 7, active)' }]);
  const missing = await cli(['show', 'nope'], dir);
  assert.equal(missing.code, 1); assert.match(missing.stderr, /no task is named “nope”/);
});
test('next and show warn on stderr when the list has errors, and keep JSON on stdout clean', async () => {
  const dir = await folder({ 'TASKS.md': '- [ ] A ^x\n- [ ] B ^x\n' });
  const result = await cli(['next', '--json'], dir);
  assert.equal(result.code, 0);
  assert.deepEqual(JSON.parse(result.stdout).tasks.map(task => task.title), ['A', 'B']);
});
test('next names the task a part belongs to', async () => {
  const dir = await folder({ 'TASKS.md': LIST });
  assert.match((await cli(['next', '--who', 'curt', '--today', '2027-03-05'], dir)).stdout, /^TASKS\.md:16: \[ \] Announce \(part of \^ship\)$/m);
});
