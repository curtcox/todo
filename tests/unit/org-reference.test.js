import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build } from './helpers.js';
import { editDocument } from '../../src/edit/index.js';
import { normalize } from '../../src/document.js';
import { examples } from '../../src/examples.js';
// Emacs is the authority on Org. Skipped where it is not installed.
const missing = spawnSync('emacs', ['--version']).error ? 'Emacs is not installed' : false;
// With REFERENCE_TOOLS=required, as in CI, a missing Emacs fails instead of skipping.
if (missing && process.env.REFERENCE_TOOLS === 'required') throw new Error(`${missing}, and REFERENCE_TOOLS=required`);
// Emacs reads the list from a file named on its command line: on Linux it cannot
// insert-file-contents from a pipe.
const LISP = `(progn (require 'org) (insert-file-contents (car command-line-args-left)) (org-mode)
  (org-map-entries (lambda () (when (org-get-todo-state)
    (princ (format "%s|%s|%s|%s|%s\\n" (org-get-heading t t t t) (if (org-entry-is-done-p) "done" "open")
      (or (org-entry-get nil "DEADLINE") "") (or (org-entry-get nil "SCHEDULED") "") (or (org-entry-get nil "CLOSED") "")))))))`;
const run = src => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'org-reference-')), file = path.join(dir, 'list.org');
  try { fs.writeFileSync(file, src); return execFileSync('emacs', ['-Q', '--batch', '--eval', LISP, file], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); }
  finally { fs.rmSync(dir, { recursive: true, force: true }); }
};
const emacs = src => run(src).trim().split('\n').map(line => { const [title, state, ...dates] = line.split('|'); return [title, state, ...dates.map(date => /\d{4}-\d\d-\d\d/.exec(date)?.[0] ?? '')]; });
const ours = async src => (await build(src, { format: 'org' })).tasks.filter(task => !task.source.dateless).map(task => [task.title, ['done', 'cancelled'].includes(task.status) ? 'done' : 'open', task.due ?? '', task.start ?? '', task.done ?? '']);
const SAMPLE = `#+TODO: TODO WAIT(w@) | DONE CANCELLED
* TODO One :tag:
  DEADLINE: <2027-03-14 Sun 10:00 +1w> SCHEDULED: <2027-03-01 Mon>
* WAIT [#B] Two
CLOSED: [2027-01-01 Fri]
* TODOx Three
* TODO Four

DEADLINE: <2027-03-14 Sun>
** CANCELLED Five
#+begin_example
* TODO Six
#+end_example
`;
test('Emacs reads Org the same way', { skip: missing }, async () => {
  for (const src of [SAMPLE, ...examples.filter(item => item.id.startsWith('org-')).map(item => item.document.src)]) assert.deepEqual(await ours(src), emacs(src));
});
test('Emacs agrees about edited Org', { skip: missing }, async () => {
  for (const change of [{ kind: 'status', value: 'done' }, { kind: 'due', value: '2030-01-01' }]) {
    const { src } = await editDocument(normalize({ src: SAMPLE, todo: { format: 'org' } }), 't2', change, '2027-03-05');
    assert.deepEqual(await ours(src), emacs(src)); assert.notEqual(src, SAMPLE);
  }
});
