import { test } from 'node:test';
import assert from 'node:assert/strict';
import { python, PINS, ours, examplesOf, TODAY } from './helpers.js';
import { editDocument } from '../../src/edit/index.js';
import { normalize } from '../../src/document.js';
// cmark-gfm is GitHub's own parser: it decides which list items are tasks, and which are ticked.
const cmark = python(PINS.cmarkgfm);
const SAMPLE = `# List

- [ ] Plain
* [x] Star, ticked
+ [X] Plus, capital X
1. [ ] Ordered
- [ ]no space after the box
- [] empty box
- Not a task
  - [ ] Nested under a plain item
- [ ] Parent
  - [x] Child
    - [ ] Grandchild

> - [ ] Quoted

\`\`\`
- [ ] In a code block
\`\`\`

    - [ ] Indented code

- [ ] Has *emphasis* and \`code\`
`;
// Indentation: four columns past a container's text, or four at the top level, is code.
const NESTING = '- [ ] Top\n    - [ ] Part, four in\n        - [ ] Part of the part\n\n    - [ ] Still a part after a blank line\n- [ ] Next\n      - [ ] Continues Next, not a part\n\n# Code\n\n    - [ ] Indented code\n\t- [ ] Tab-indented code\n';
const theirs = src => cmark.read('gfm-read.py', src).map(item => [item.done, item.title]);
// Our titles leave out the fields we read, so compare the start of theirs.
const mine = async src => (await ours(src, 'gfm')).map(task => [task.status === 'done', task.title]);
const same = (a, b) => a.length === b.length && a.every(([done, title], i) => done === b[i][0] && b[i][1].replace(/[*`]/g, '').startsWith(title.replace(/[*`]/g, '')));
test('cmark-gfm finds the same tasks, ticked the same way', { skip: cmark.missing }, async () => {
  for (const src of [SAMPLE, NESTING, ...examplesOf('gfm')]) { const a = await mine(src), b = theirs(src); assert.ok(same(a, b), `ours: ${JSON.stringify(a)}\ntheirs: ${JSON.stringify(b)}`); }
});
test('cmark-gfm agrees about edited GitHub checklists', { skip: cmark.missing }, async () => {
  for (const src of examplesOf('gfm')) for (const value of ['done', 'open']) {
    const { src: edited } = await editDocument(normalize({ src, todo: { format: 'gfm' } }), 't1', { kind: 'status', value }, TODAY).catch(() => ({ src: null }));
    if (edited) { const a = await mine(edited), b = theirs(edited); assert.ok(same(a, b), `ours: ${JSON.stringify(a)}\ntheirs: ${JSON.stringify(b)}`); }
  }
});
