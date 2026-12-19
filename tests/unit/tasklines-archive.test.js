import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { archivePath } from '../../scripts/tasklines.mjs';
const run = promisify(execFile), SCRIPT = new URL('../../scripts/tasklines.mjs', import.meta.url).pathname;
const cli = (args, cwd) => run(process.execPath, [SCRIPT, ...args, '--today', '2027-03-05'], { cwd }).then(({ stdout, stderr }) => ({ code: 0, stdout, stderr }), error => ({ code: error.code, stdout: error.stdout, stderr: error.stderr }));
async function folder(files) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'tasklines-'));
  for (const [name, text] of Object.entries(files)) await fs.writeFile(path.join(dir, name), text);
  return dir;
}
const read = (dir, name) => fs.readFile(path.join(dir, name), 'utf8');

const LIST = `# Work

- @claude can:js

## Built

- [x] Parser ^parser done:2027-01-10
- [x] Check ^check after:parser done:2027-02-20
  - [x] Strict mode done:2027-02-01
- [-] Dropped idea ^idea
- [x] Rotate keys ^rotate every:1y done:2027-01-01

## Next

- [ ] Ship ^ship after:check
`;

test('the archive is named after the list', () => {
  assert.deepEqual(['TASKS.md', 'docs/work.markdown', 'plan', 'a.b/c'].map(archivePath), ['TASKS-done.md', 'docs/work-done.markdown', 'plan-done', 'a.b/c-done']);
});
test('archive --all moves every finished task nothing left names, and says what it kept', async () => {
  const dir = await folder({ 'TASKS.md': LIST });
  const out = await cli(['archive', '--all'], dir);
  assert.equal(out.code, 0, out.stderr);
  assert.equal(out.stdout, `TASKS.md: archived one task to TASKS-done.md
TASKS-done.md:7: [-] Dropped idea ^idea
Kept ^parser “Parser” (line 7, done): ^check “Check” (line 8) waits for it.
Kept ^check “Check” (line 8, done): ^ship “Ship” (line 15) waits for it.
`);
  assert.equal(await read(dir, 'TASKS-done.md'), '# Work: archive\n\nFinished tasks moved from [TASKS.md](TASKS.md) by `tasklines archive`. Their names are not reused there.\n\n## Built\n\n- [-] Dropped idea ^idea\n');
  assert.doesNotMatch(await read(dir, 'TASKS.md'), /Dropped idea/);
  for (const file of ['TASKS.md', 'TASKS-done.md']) assert.equal((await cli(['check', '--strict', file], dir)).code, 0, file);
});
test('archive by name moves a task with its parts, and refuses one that is still needed', async () => {
  const dir = await folder({ 'TASKS.md': LIST });
  const refused = await cli(['archive', 'parser'], dir);
  assert.equal(refused.code, 1);
  assert.equal(refused.stderr, '“Parser” (line 7) cannot be archived: ^check “Check” (line 8) waits for it.\n');
  assert.equal(await read(dir, 'TASKS.md'), LIST);
  await fs.writeFile(path.join(dir, 'TASKS.md'), LIST.replace(' after:check', ''));
  assert.equal((await cli(['archive', 'parser', 'check', '--json'], dir)).code, 0);
  const archived = await read(dir, 'TASKS-done.md');
  assert.match(archived, /\n- \[x\] Parser \^parser done:2027-01-10\n- \[x\] Check \^check after:parser done:2027-02-20\n {2}- \[x\] Strict mode done:2027-02-01\n$/);
  // An archived name is not reused, and show says where the task went.
  assert.match((await cli(['show', 'check'], dir)).stderr, /no task is named “check”\. It was archived: TASKS-done\.md:8\./);
  assert.match((await cli(['add', 'Check again', '--name', 'check'], dir)).stderr, /already used in TASKS-done\.md/);
  assert.match((await cli(['add', 'Check'], dir)).stdout, /\^check-2/);
});
test('archive --before keeps recent work, and --section sweeps one section', async () => {
  const list = LIST.replace(' after:check', '');
  const dir = await folder({ 'TASKS.md': list });
  const early = await cli(['archive', '--all', '--before', '2027-02-15'], dir);
  assert.equal(early.stdout, `TASKS.md: Nothing can be archived from before 2027-02-15. Nothing was changed.
Kept ^parser “Parser” (line 7, done): ^check “Check” (line 8) waits for it.
Kept ^check “Check” (line 8, done): it was finished on 2027-02-20.
Kept ^idea “Dropped idea” (line 10, cancelled): it has no done: date.
`);
  const dry = await cli(['archive', '--all', '--before', '2027-03-01', '--dry-run'], dir);
  assert.match(dry.stdout, /^TASKS\.md: not written \(--dry-run\)\n- TASKS\.md:7: - \[x\] Parser \^parser done:2027-01-10\n- TASKS\.md:8: /);
  assert.match(dry.stdout, /\n\+ TASKS-done\.md:7: - \[x\] Parser/);
  assert.equal(await read(dir, 'TASKS.md'), list);
  await assert.rejects(fs.access(path.join(dir, 'TASKS-done.md')));
  assert.match((await cli(['archive', '--section', 'next'], dir)).stdout, /Nothing in “next” can be archived\./);
  assert.equal((await cli(['archive', '--section', 'built'], dir)).code, 0);
  assert.equal(await read(dir, 'TASKS.md'), '# Work\n\n- @claude can:js\n\n## Built\n\n- [x] Rotate keys ^rotate every:1y done:2027-01-01\n\n## Next\n\n- [ ] Ship ^ship\n');
});
test('check reads an archive with its list, so names of tasks that stayed are not missing', async () => {
  const dir = await folder({ 'TASKS.md': '- [x] A ^a\n', 'TASKS-done.md': '# Archive\n\n- [x] B after:a\n- [x] C after:gone\n' });
  const out = await cli(['check', 'TASKS-done.md'], dir);
  assert.deepEqual(out.stdout.trim().split('\n'), ['TASKS-done.md:3: info: “a” is in TASKS.md.', 'TASKS-done.md:4: warning: No task is named “gone”.', 'TASKS-done.md: 2 tasks, 0 errors, 1 warning (tasklines)']);
});
test('archive rejects bad arguments', async () => {
  const dir = await folder({ 'TASKS.md': LIST });
  for (const args of [['archive'], ['archive', 'idea', '--all'], ['archive', '--all', '--section', 'Built'], ['archive', 'idea', '--before', '2027-01-01'], ['archive', '--all', '--before', 'soon']])
    assert.equal((await cli(args, dir)).code, 2, args.join(' '));
  assert.equal((await cli(['archive', 'idea', '--to', 'TASKS.md'], dir)).code, 1);
  assert.equal((await cli(['archive', 'nope'], dir)).code, 1);
});
