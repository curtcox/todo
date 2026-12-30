import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { priorityRank, nextTasks, findTask, freeName, dueAgain } from '../../scripts/tasklines.mjs';
import { build } from './helpers.js';
const run = promisify(execFile), SCRIPT = new URL('../../scripts/tasklines.mjs', import.meta.url).pathname;
const cli = (args, cwd) => run(process.execPath, [SCRIPT, ...args], { cwd }).then(({ stdout, stderr }) => ({ code: 0, stdout, stderr }), error => ({ code: error.code, stdout: error.stdout, stderr: error.stderr }));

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

test('show exposes evidence and strict checks accept finished tasks with or without it', async () => {
  const dir = await folder({ 'TASKS.md': '- [x] Shipped ^ship ref:https://example.org/pull/12,62b0528\n- [x] Legacy ^legacy\n' });
  assert.equal((await cli(['check', '--strict'], dir)).code, 0);
  assert.deepEqual(JSON.parse((await cli(['show', 'ship', '--json'], dir)).stdout).task.refs, ['https://example.org/pull/12', '62b0528']);
  assert.match((await cli(['show', 'ship'], dir)).stdout, /Evidence:\n  https:\/\/example[.]org\/pull\/12\n  62b0528/);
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
test('a finished repeating task is due again its interval after it was done', () => {
  const again = (done, recurrence) => dueAgain({ done, recurrence });
  assert.deepEqual([again('2027-01-01', '1d'), again('2027-01-01', '2w'), again('2027-01-31', '1m'), again('2028-02-29', '1y'), again('2026-12-31', '2m'), again('2027-01-01', 'y')],
    ['2027-01-02', '2027-01-15', '2027-02-28', '2029-02-28', '2027-02-28', '2028-01-01']);
  assert.deepEqual([again('2027-01-01', '+1w'), again('2027-01-01', 'every week'), again('2027-01-01', 'FREQ=MONTHLY;INTERVAL=3')], ['2027-01-08', '2027-01-08', '2027-04-01']);
  assert.deepEqual([again(null, '1w'), again('2027-01-01', null), again('2027-01-01', 'FREQ=WEEKLY;BYDAY=MO')], [null, null, null]);
});
test('next lists finished repeating tasks that are due again, by when they fell due', async () => {
  const src = '- @curt can:secrets\n- [x] Rotate the secret who:curt every:1y done:2026-02-01\n- [x] Renew the cert every:1m done:2027-01-31\n- [x] Back up every:1w done:2027-03-01\n'
    + '- [x] Once done:2026-01-01\n- [ ] Write docs due:2027-03-04\n- [-] Dropped every:1d done:2027-01-01\n';
  const model = await build(src), titles = options => nextTasks(model, options).map(task => task.title);
  assert.deepEqual(titles(), ['Rotate the secret', 'Renew the cert', 'Write docs']);
  assert.deepEqual(titles({ who: 'curt' }), ['Rotate the secret', 'Renew the cert', 'Write docs']);
  assert.deepEqual(titles({ who: 'claude' }), ['Renew the cert', 'Write docs']);
  assert.deepEqual(nextTasks(await build('x 2027-02-01 Back up rec:1w\nx 2027-03-01 Water rec:1w', { format: 'todotxt' })).map(task => task.title), ['Back up']);
  const dir = await folder({ 'TASKS.md': src }), today = ['--today', '2027-03-05'];
  assert.match((await cli(['next', ...today], dir)).stdout, /^TASKS\.md:3: \[x\] Renew the cert \(repeats, due again since 2027-02-28\)$/m);
  assert.equal(JSON.parse((await cli(['next', '--json', ...today], dir)).stdout).tasks[0].dueAgain, '2027-02-01');
  assert.match((await cli(['show', '3', ...today], dir)).stdout, /\nRepeats: 1m; due again since 2027-02-28\n/);
  assert.match((await cli(['show', '4', ...today], dir)).stdout, /\nRepeats: 1w; due again on 2027-03-08\n/);
});
test('link prints a link the app reads back as the same list and settings', async () => {
  const { urlState } = await import('../../src/config.js');
  const src = '# W\n\n- [ ] Ship ^pub\n', dir = await folder({ 'TASKS.md': src, 'list.txt': 'Call Mum +family\n' });
  const plain = (await cli(['link'], dir)).stdout.trim();
  assert.match(plain, /^https:\/\/curtcox\.github\.io\/todo\/#v1\.[A-Za-z0-9+$-]+$/);
  assert.deepEqual(urlState.parse(plain).doc, { src, todo: { format: 'tasklines', layout: 'outline', show: 'all', today: null, weekStart: 1 } });
  const chosen = await cli(['link', '--layout', 'board', '--show', 'todo', '--view', 'tasks', '--today', '2027-03-05', '--base', 'http://127.0.0.1:4180/', '--json'], dir);
  const out = JSON.parse(chosen.stdout), intent = urlState.parse(out.href);
  assert.ok(out.href.startsWith('http://127.0.0.1:4180/?view=tasks#v1.')); assert.equal(out.length, out.href.length);
  assert.equal(intent.view, 'tasks'); assert.deepEqual(intent.doc.todo, { format: 'tasklines', layout: 'board', show: 'todo', today: '2027-03-05', weekStart: 1 });
  // Files that are not Markdown keep auto detection, so a link of default settings carries only the text.
  const auto = urlState.parse((await cli(['link', 'list.txt'], dir)).stdout.trim());
  assert.deepEqual(auto.doc, { src: 'Call Mum +family\n', todo: { format: 'auto', layout: 'outline', show: 'all', today: null, weekStart: 1 } });
  for (const args of [['--layout', 'nope'], ['--show', 'some'], ['--view', 'wide'], ['--base', 'ftp://x'], ['--base', 'nope'], ['a.md', 'b.md']]) assert.equal((await cli(['link', ...args], dir)).code, 2, args.join(' '));
  assert.equal((await cli(['link', 'missing.md'], dir)).code, 1);
  const broken = await cli(['link'], await folder({ 'TASKS.md': '- [ ] A ^x\n- [ ] B ^x\n' }));
  assert.equal(broken.code, 0); assert.match(broken.stderr, /one error; run check/);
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

const WORK = `# Work

- @claude can:js

## Build

- [x] Base ^base done:2027-03-01
- [ ] Check ^check after:base
  - [ ] Part one
- [ ] Next ^next after:check
- [ ] Ana's ^anas who:ana
`;
const at = (dir, ...args) => cli([...args, '--today', '2027-03-05'], dir);
const read = dir => fs.readFile(path.join(dir, 'TASKS.md'), 'utf8');
test('start claims a ready task, and refuses held-up, finished or someone else’s tasks', async () => {
  const dir = await folder({ 'TASKS.md': WORK });
  const held = await at(dir, 'start', 'next', '--who', 'claude');
  assert.equal(held.code, 1); assert.match(held.stderr, /held up: it waits for \^check “Check” \(line 8, ready\)\. Use --force/); assert.equal(await read(dir), WORK);
  assert.equal((await at(dir, 'start', 'anas', '--who', 'claude')).code, 1);
  assert.match((await at(dir, 'start', 'anas', '--who', 'claude')).stderr, /assigned to ana/);
  assert.equal((await at(dir, 'start', 'base')).code, 1);
  const started = await at(dir, 'start', 'check', '--who', '@claude');
  assert.equal(started.code, 0); assert.equal(started.stdout, 'TASKS.md:8: [/] Check ^check who:claude\n');
  assert.match(await read(dir), /^- \[\/\] Check \^check after:base who:claude$/m);
  const again = await at(dir, 'start', 'check', '--who', 'claude');
  assert.equal(again.code, 0); assert.match(again.stdout, /already in progress\. Nothing was changed\./);
  assert.equal((await at(dir, 'start', 'next', '--force')).code, 0);
  assert.match(await read(dir), /^- \[\/\] Next \^next after:check$/m);
});
test('done ticks with today’s date and a note, and waits for parts unless forced', async () => {
  const dir = await folder({ 'TASKS.md': WORK });
  const early = await at(dir, 'done', 'check');
  assert.equal(early.code, 1); assert.match(early.stderr, /parts still to do: “Part one”/);
  assert.equal((await at(dir, 'done', '9', '--note', 'Merged in abc123')).code, 0);
  assert.equal((await at(dir, 'done', 'check')).code, 0);
  assert.equal(await read(dir), WORK.replace('- [ ] Check ^check after:base\n  - [ ] Part one\n', '- [x] Check ^check after:base done:2027-03-05\n  - [x] Part one done:2027-03-05\n    Merged in abc123\n'));
  assert.match((await at(dir, 'done', 'check')).stdout, /already done\. Nothing was changed\./);
});
test('done renews a repeating task once a day, and other formats refuse', async () => {
  const dir = await folder({ 'TASKS.md': '- [x] Rotate ^rotate every:1y done:2026-01-15\n- [ ] Once ^once\n', 'list.txt': 'x 2026-01-15 Back up rec:1w\n' });
  assert.equal((await at(dir, 'done', 'rotate', '--note', 'Rotated')).code, 0);
  assert.equal(await read(dir), '- [x] Rotate ^rotate every:1y done:2027-03-05\n  Rotated\n- [ ] Once ^once\n');
  assert.match((await at(dir, 'done', 'rotate')).stdout, /repeats, and was already done today\. Nothing was changed\./);
  const other = await cli(['done', '1', 'list.txt', '--today', '2027-03-05'], dir);
  assert.equal(other.code, 1); assert.match(other.stderr, /cannot be renewed in todo\.txt lists/);
});
test('release, cancel and note', async () => {
  const dir = await folder({ 'TASKS.md': WORK });
  assert.match((await at(dir, 'release', 'check')).stderr, /not in progress; it is ready/);
  await at(dir, 'start', 'check', '--who', 'claude');
  assert.equal((await at(dir, 'release', 'check', '--who', 'claude', '--note', 'Stuck on the parser')).code, 0);
  assert.match(await read(dir), /^- \[ \] Check \^check after:base\n {2}- \[ \] Part one\n {2}Stuck on the parser$/m);
  assert.equal((await at(dir, 'cancel', 'anas', '--note', 'Not needed')).code, 0);
  assert.equal((await at(dir, 'note', 'next', 'Waiting on review')).code, 0);
  assert.match(await read(dir), /^- \[-\] Ana's \^anas who:ana\n {2}Not needed$/m);
  assert.match(await read(dir), /^- \[ \] Next \^next after:check\n {2}Waiting on review$/m);
  const bad = await cli(['note', '--today', '2027-03-05', 'next', '--', '- a list item'], dir);
  assert.equal(bad.code, 1); assert.match(bad.stderr, /not made/);
});
test('add names a new task, places it, and refuses one that would not read back or adds an error', async () => {
  const dir = await folder({ 'TASKS.md': WORK });
  const added = await at(dir, 'add', 'Write the docs', 'after:next', 'who:claude', '--section', 'build');
  assert.equal(added.code, 0); assert.equal(added.stdout, 'TASKS.md:12: [ ] Write the docs ^write-docs who:claude\n');
  assert.equal((await at(dir, 'add', 'Part two', '--under', 'check', '--name', 'two')).code, 0);
  assert.equal(await read(dir), WORK.replace('  - [ ] Part one\n', '  - [ ] Part one\n  - [ ] Part two ^two\n') + '- [ ] Write the docs ^write-docs after:next who:claude\n');
  assert.match((await at(dir, 'add', 'Bad', 'due:tomorrow')).stderr, /title would read as “Bad \^bad due:tomorrow”/);
  assert.match((await at(dir, 'add', 'Loop', '--name', 'loop', 'after:loop')).stderr, /would add an error: line \d+: These tasks wait for each other: Loop → Loop\./);
  assert.match((await at(dir, 'add', 'X', '--name', 'two')).stderr, /already used on line 10/);
  assert.match((await at(dir, 'add', 'X', '--section', 'Nope')).stderr, /no section is called “Nope”\. Sections: “Build”/);
  assert.match((await at(dir, 'add', 'X', '--under', 'nope')).stderr, /no task is named “nope”/);
});
test('--dry-run shows the change without writing; --json reports it', async () => {
  const dir = await folder({ 'TASKS.md': WORK });
  const dry = await at(dir, 'start', 'check', '--who', 'claude', '--dry-run');
  assert.equal(dry.stdout, 'TASKS.md: not written (--dry-run)\n- 8: - [ ] Check ^check after:base\n+ 8: - [/] Check ^check after:base who:claude\n');
  assert.equal(await read(dir), WORK);
  const json = JSON.parse((await at(dir, 'add', 'New', '--json')).stdout);
  assert.deepEqual({ written: json.written, name: json.task.name, line: json.task.line, removed: json.removed, added: json.added },
    { written: true, name: 'new', line: 12, removed: [], added: [{ line: 12, text: '- [ ] New ^new' }] });
  const refused = await at(dir, 'start', 'nope', '--json');
  assert.equal(refused.code, 1); assert.deepEqual(JSON.parse(refused.stdout), { file: 'TASKS.md', written: false, refused: 'TASKS.md: no task is named “nope”.' });
});
test('a list with errors is not edited unless forced, and other formats refuse what they cannot say', async () => {
  const dir = await folder({ 'TASKS.md': '- [ ] A ^x\n- [ ] B ^x\n', 'todo.txt': 'Call mum\n', 'other.md': '- [ ] A\n' });
  assert.match((await at(dir, 'start', 'x')).stderr, /has an error, so it was not edited/);
  assert.equal((await at(dir, 'start', 'x', '--force')).code, 0);
  assert.match((await at(dir, 'start', '1', 'todo.txt')).stderr, /todo\.txt lists cannot have this edit made here/);
  assert.equal((await at(dir, 'done', '1', 'todo.txt')).code, 0);
  assert.equal(await fs.readFile(path.join(dir, 'todo.txt'), 'utf8'), 'x 2027-03-05 Call mum\n');
  assert.equal((await at(dir, 'done', '1', '--file', 'other.md')).code, 0);
  for (const args of [['start'], ['note', 'x'], ['add'], ['add', 'X', '--under', 'a', '--section', 'b'], ['add', 'X', '--name', '1x'], ['start', 'x', 'a.md', 'b.md'], ['note', 'x', 'text', '--note', 'n'], ['start', 'x', '--who', 'two words']])
    assert.equal((await at(dir, ...args)).code, 2, args.join(' '));
});
test('new names come from the title and never clash', async () => {
  const model = await build('- [ ] A ^write-docs\n- [ ] B ^write-docs-2');
  assert.deepEqual(['Write the docs', 'Résumé: update it!', '42 things', '', 'A very long title that keeps going'].map(title => freeName(title, model)),
    ['write-docs-3', 'resume-update-it', 'task-42-things', 'task', 'very-long-title-that']);
});
test('the package other repositories install holds every file the command line imports', async () => {
  const root = path.dirname(path.dirname(SCRIPT));
  const [{ files }] = JSON.parse((await run('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], { cwd: root })).stdout);
  const packed = new Set(files.map(file => file.path)), seen = new Set();
  const walk = async file => {
    if (seen.has(file)) return;
    seen.add(file);
    for (const [, spec] of (await fs.readFile(file, 'utf8')).matchAll(/(?:from\s+|import\s*\(\s*|import\s+)['"](\.[^'"]+)['"]/g)) await walk(path.resolve(path.dirname(file), spec));
  };
  await walk(SCRIPT);
  assert.ok(seen.size > 20);
  assert.deepEqual([...seen].map(file => path.relative(root, file)).filter(file => !packed.has(file)), []);
  assert.ok(packed.has('package.json') && packed.has('LICENSE'));
});
test('the command line runs through a link named tasklines, as npm installs it', async () => {
  const dir = await folder({ 'TASKS.md': '- [ ] A ^a\n' }), link = path.join(dir, 'tasklines');
  await fs.symlink(SCRIPT, link);
  const { stdout } = await run(process.execPath, [link, 'next'], { cwd: dir });
  assert.equal(stdout.trim(), 'TASKS.md:1: [ ] A ^a');
  const usage = await run(process.execPath, [link], { cwd: dir }).catch(error => error);
  assert.equal(usage.code, 2);
  assert.match(usage.stderr, /^Usage: tasklines /);
});
