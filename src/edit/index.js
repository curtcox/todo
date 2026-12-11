import { EDITORS } from '../formats/editors.js';
import { parseDocument } from '../pipeline.js';
// Quick edits. change: { kind: 'status', value: 'done' | 'open' } or
// { kind: 'due', value: date | null }. The edited text is read again, and the
// edit is refused unless the one task changed as asked and nothing else did.
export async function editDocument(doc, id, change, today) {
  const { format, model } = await parseDocument(doc), task = model.tasks.find(item => item.id === id);
  if (!task) throw new Error('That task is no longer there.');
  if (change.kind === 'status' && task.recurrence) throw new Error('Repeating tasks cannot be ticked here yet, because formats differ on what happens next. Edit the source instead.');
  const edits = EDITORS[format](doc.src, task, change, today);
  const src = applyEdits(doc.src, edits);
  const after = await parseDocument({ ...doc, src });
  if (!onlyChanged(model, after.model, id, change)) throw new Error('This edit was not made, because it would have changed more than this task. Edit the source instead.');
  return { src };
}
export function applyEdits(src, edits) {
  return [...edits].sort((a, b) => b.from - a.from).reduce((text, { from, to, text: put }) => text.slice(0, from) + put + text.slice(to), src);
}
const plain = ({ source: _source, ...item }) => JSON.stringify(item);
function onlyChanged(before, after, id, change) {
  if (before.tasks.length !== after.tasks.length || before.title !== after.title) return false;
  if (JSON.stringify(before.people.map(plain)) !== JSON.stringify(after.people.map(plain))) return false;
  return before.tasks.every((task, index) => {
    const now = after.tasks[index];
    if (task.id !== id) return plain(task) === plain(now);
    if (change.kind === 'due') return now.due === change.value && plain({ ...task, due: null }) === plain({ ...now, due: null });
    const rest = item => plain({ ...item, status: null, done: null });
    return now.status === change.value && rest(task) === rest(now);
  });
}
// The smallest single replacement that turns one text into another.
export function difference(before, after) {
  let from = 0, end = 0;
  const limit = Math.min(before.length, after.length);
  while (from < limit && before[from] === after[from]) from++;
  while (end < limit - from && before[before.length - 1 - end] === after[after.length - 1 - end]) end++;
  // Never split a surrogate pair.
  if (from > 0 && /[\uD800-\uDBFF]/.test(before[from - 1])) from--;
  if (end > 0 && /[\uDC00-\uDFFF]/.test(before[before.length - end])) end--;
  return { from, to: before.length - end, text: after.slice(from, after.length - end) };
}
