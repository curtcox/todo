import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeLists, listChanges } from '../../src/merge.js';
import { normalize } from '../../src/document.js';
import { examples } from '../../src/examples.js';
import { parseDocument } from '../../src/pipeline.js';

const doc = (src, todo) => normalize({ src, todo });
const merge = async (base, mine, theirs, prefer) => mergeLists({ base: doc(base), mine: doc(mine), theirs: doc(theirs), prefer });
const BASE = '# Groceries\n\n- [ ] Milk\n- [ ] Eggs\n- [ ] Bread\n';

test('changes to different tasks are combined', async () => {
  const result = await merge(BASE, BASE.replace('[ ] Milk', '[x] Milk') + '- [ ] Tea\n', BASE.replace('- [ ] Bread\n', '- [x] Bread\n- [ ] Rice\n').replace('Eggs', 'Six eggs'));
  assert.deepEqual([result.clean, result.conflicts, result.reason], [true, [], null]);
  assert.equal(result.doc.src, '# Groceries\n\n- [x] Milk\n- [ ] Six eggs\n- [x] Bread\n- [ ] Rice\n- [ ] Tea\n');
});
test('the same change on both sides is made once, and an identical list is itself', async () => {
  const both = BASE.replace('[ ] Milk', '[x] Milk') + '- [ ] Tea\n';
  assert.deepEqual(await merge(BASE, both, both), { doc: doc(both), clean: true, conflicts: [], reason: null });
  assert.equal((await merge(BASE, BASE + '- [ ] Tea\n- [ ] Jam\n', BASE + '- [ ] Rice\n- [ ] Tea\n')).doc.src, BASE + '- [ ] Rice\n- [ ] Tea\n- [ ] Jam\n');
});
test('different changes to one line wait for a choice', async () => {
  const mine = BASE.replace('Milk', 'Oat milk'), theirs = BASE.replace('[ ] Milk', '[x] Milk') + '- [ ] Tea\n';
  const result = await merge(BASE, mine, theirs);
  assert.equal(result.clean, false);
  assert.deepEqual(result.conflicts, [{ line: 3, base: ['- [ ] Milk'], mine: ['- [ ] Oat milk'], theirs: ['- [x] Milk'] }]);
  assert.equal(result.doc.src, mine + '- [ ] Tea\n');
  assert.equal((await merge(BASE, mine, theirs, 'theirs')).doc.src, theirs);
});
test('text that merges but no longer means the same is a clash, with the reason', async () => {
  // One side names a task, the other uses that name for another task.
  const twice = await merge('- [ ] A ^a\n- [ ] B\n- [ ] C\n', '- [ ] A ^a\n- [ ] B ^n\n- [ ] C\n', '- [ ] A ^a\n- [ ] B\n- [ ] C ^n\n');
  assert.equal(twice.clean, false);
  assert.match(twice.reason, /Together they would have a problem: The name “n” is already used/);
  // One side deletes what the other now waits for.
  const missing = await merge('- [ ] A ^a\n- [ ] B\n- [ ] C\n', '- [ ] B\n- [ ] C\n', '- [ ] A ^a\n- [ ] B\n- [ ] C after:a\n');
  assert.match(missing.reason, /No task is named “a”/);
  // One side deletes a parent while the other adds a part to it.
  const orphan = await merge('- [ ] X\n- [ ] A\n  - [ ] A1\n- [ ] B\n', '- [ ] X\n- [ ] B\n', '- [ ] X\n- [ ] A\n  - [ ] A1\n  - [ ] A2\n- [ ] B\n');
  assert.equal(orphan.clean, false);
  // Notes and title of one task, changed on different lines.
  const one = await merge('- [ ] A\n  note\n- [ ] B\n', '- [ ] A1\n  note\n- [ ] B\n', '- [ ] A\n  other note\n- [ ] B\n');
  assert.match(one.reason, /You both changed the same task/);
  assert.deepEqual(one.conflicts, []);
});
test('settings merge one by one; two different formats are a clash', async () => {
  const on = (todo, src = BASE) => doc(src, todo);
  const merged = await mergeLists({ base: on({}), mine: on({ layout: 'board' }), theirs: on({ show: 'todo', layout: 'agenda' }, BASE + '- [ ] Tea\n') });
  assert.deepEqual([merged.clean, merged.doc.todo.layout, merged.doc.todo.show, merged.doc.src], [true, 'board', 'todo', BASE + '- [ ] Tea\n']);
  assert.match((await mergeLists({ base: on({}), mine: on({ format: 'gfm' }), theirs: on({ format: 'obsidian' }) })).reason, /different format/);
});
test('every example, in every format, combines an edit at each end', async () => {
  let combined = 0;
  for (const { id, document } of examples) {
    const base = normalize(document), lines = base.src.split('\n'), { model } = await parseDocument(base);
    if (model.tasks.length < 2) continue;
    // A changed title on the first task by one side, on the last by the other.
    const change = (task, mark) => { const at = task.source.line - 1, next = [...lines]; const i = next.findIndex((line, n) => n >= at && line.includes(task.title)); if (i < 0) return null; next[i] = next[i].replace(task.title, `${task.title} ${mark}`); return { ...base, src: next.join('\n') }; };
    const mine = change(model.tasks[0], 'one'), theirs = change(model.tasks.at(-1), 'two');
    if (!mine || !theirs) continue;
    const result = await mergeLists({ base, mine, theirs });
    if (result.clean) { combined++; assert.ok(result.doc.src.includes(' one') && result.doc.src.includes(' two'), id); } else assert.ok(result.reason || result.conflicts.length, id);
  }
  assert.ok(combined >= 20, `${combined} examples combined`);
});
test('what came in is told by task', async () => {
  const changes = (before, after) => listChanges({ before: doc(before), after: doc(after) });
  assert.deepEqual(await changes(BASE, BASE.replace('[ ] Milk', '[x] Milk').replace('- [ ] Eggs\n', '') + '- [ ] Tea\n'), ['Done: Milk', 'Added: Tea', 'Removed: Eggs']);
  assert.deepEqual(await changes('- [ ] A ^a\n', '- [ ] B ^a\n'), ['Renamed: A → B']);
  assert.deepEqual(await changes(BASE, BASE.replace('\n\n', '\nFor Saturday.\n\n')), ['Text around the tasks changed.']);
  assert.deepEqual(await changes(BASE, BASE), []);
});
