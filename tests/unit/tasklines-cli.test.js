import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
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
  for (const args of [[], ['check'], ['nope', 'plain.md'], ['check', '--format', 'nope', 'plain.md'], ['check', '--today', '2027-02-30', 'plain.md']]) assert.equal((await cli(args, dir)).code, 2, args.join(' '));
});
