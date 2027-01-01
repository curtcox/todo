import { EDITORS, ADDERS, EDIT_KINDS, editKind } from '../formats/editors.js';
import { parseDocument } from '../pipeline.js';
import { formatLabel } from '../formats/registry.js';
import { KINDS } from './kinds.js';
// Quick edits. KINDS describes each kind of change, and EDIT_KINDS says which
// formats can make it: every one can tick, untick and set due dates.
// The edited text is read again, and the edit is refused unless the one task
// changed as asked and nothing else did.
export async function editDocument(doc, id, change, today) {
  const { format, model } = await parseDocument(doc), task = model.tasks.find(item => item.id === id);
  if (!task) throw new Error('That task is no longer there.');
  const kind = Object.hasOwn(KINDS, change.kind) ? KINDS[change.kind] : {}, label = formatLabel(format);
  if (!EDIT_KINDS[format].has(editKind(change))) throw new Error(kind.missing?.(task, label) ?? `${label} lists cannot have this edit made here. Edit the source instead.`);
  const refusal = kind.refusal?.(task, change.value, model);
  if (refusal) throw new Error(refusal);
  const edits = EDITORS[format](doc.src, task, change, today);
  const src = applyEdits(doc.src, edits);
  const after = await parseDocument({ ...doc, src });
  const outcome = onlyChanged(model, after.model, id, change, today);
  if (outcome !== true) throw new Error(`This edit was not made, because ${outcome}. Edit the source instead.`);
  return { src };
}

// Adds a task: { title, name, fields: ['after:a', …], under: task id | null, section: index | null }.
// Without `under` or `section` it goes at the end. The text is read again, and the
// task is refused unless it reads back exactly as asked and no other task changed.
export async function addTask(doc, spec) {
  const { format, model } = await parseDocument(doc);
  if (!ADDERS[format]) throw new Error(`Tasks cannot be added to ${formatLabel(format)} lists here yet.`);
  if (typeof spec.title !== 'string' || !spec.title.trim() || /[\r\n]/.test(spec.title)) throw new Error('A task’s title must be one line of text.');
  const taken = spec.name && model.tasks.find(task => task.key === spec.name);
  if (taken) throw new Error(`The name “${spec.name}” is already used on line ${taken.source?.line}.`);
  const { edit, line, section } = ADDERS[format](doc.src, model, spec);
  const src = applyEdits(doc.src, [edit]);
  const after = await parseDocument({ ...doc, src });
  const index = after.model.tasks.findIndex(task => task.source?.line === line);
  const outcome = index < 0 ? 'the new line would not be read as a task' : onlyAdded(model, after.model, index, { ...spec, section });
  if (outcome !== true) throw new Error(`This task was not added, because ${outcome}.`);
  return { src, line, id: after.model.tasks[index].id };
}

export function applyEdits(src, edits) {
  return [...edits].sort((a, b) => b.from - a.from).reduce((text, { from, to, text: put }) => text.slice(0, from) + put + text.slice(to), src);
}
const plain = ({ source: _source, ...item }) => JSON.stringify(item);
const OTHERS = 'it would have changed more than this task';
// true, or why not.
function onlyChanged(before, after, id, change, today) {
  if (before.tasks.length !== after.tasks.length || before.title !== after.title) return OTHERS;
  if (JSON.stringify(before.people.map(plain)) !== JSON.stringify(after.people.map(plain))) return OTHERS;
  let target = true;
  for (const [index, task] of before.tasks.entries()) {
    const now = after.tasks[index];
    if (task.id !== id) { if (plain(task) !== plain(now)) return OTHERS; continue; }
    const { wants, loose = [] } = KINDS[change.kind], wanted = wants(task, change.value, { tasks: before.tasks, today });
    const rest = item => plain({ ...item, ...Object.fromEntries([...Object.keys(wanted), ...loose].map(key => [key, null])) });
    target = Object.entries(wanted).every(([key, value]) => JSON.stringify(now[key]) === JSON.stringify(value)) && rest(task) === rest(now);
  }
  return target || 'the task would not read back as asked';
}
// Is the new task as asked, and every other task as it was? The new task shifts
// the ids after it by one, so ids are compared by what they point at.
function onlyAdded(before, after, index, spec) {
  if (after.tasks.length !== before.tasks.length + 1 || before.title !== after.title) return OTHERS.replace('this task', 'the new task');
  if (JSON.stringify(before.people.map(plain)) !== JSON.stringify(after.people.map(plain))) return OTHERS.replace('this task', 'the new task');
  const old = id => { const at = Number(id?.slice(1)); return id === null ? null : at < index ? id : at === index ? 'new' : `t${at - 1}`; };
  const renumber = task => ({ ...task, id: old(task.id), parent: old(task.parent), dependsOn: task.dependsOn.map(item => ({ ...item, id: old(item.id) })) });
  const rest = after.tasks.filter((_, at) => at !== index).map(renumber);
  if (rest.some((task, at) => plain(task) !== plain(before.tasks[at]))) return OTHERS.replace('this task', 'the new task');
  const added = renumber(after.tasks[index]);
  if (added.title !== spec.title.trim()) return `its title would read as “${added.title}”; check its fields`;
  if (added.status !== 'open' || added.key !== (spec.name ?? null) || added.parent !== (spec.under ?? null) || added.section !== (spec.section ?? null)) return 'it would not be read where and as asked';
  return true;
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
