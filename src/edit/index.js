import { EDITORS, ADDERS, EDIT_KINDS, editKind } from '../formats/editors.js';
import { parseDocument } from '../pipeline.js';
import { formatLabel } from '../formats/registry.js';
// Quick edits. change is one of
//   { kind: 'status', value: 'done' | 'open' | 'active' | 'cancelled' }
//   { kind: 'due', value: date | null }
//   { kind: 'start', value: date | null }
//   { kind: 'after', value: name }       makes a task wait for another in its list
//   { kind: 'who', value: [name…] }      sets who a task is assigned to
//   { kind: 'note', value: text }        adds one line to a task's notes
//   { kind: 'renew' }                    ticks a repeating task again: done, today
// Every format can tick, untick and set due dates; the rest are listed in EDIT_KINDS.
// The edited text is read again, and the edit is refused unless the one task
// changed as asked and nothing else did.
export async function editDocument(doc, id, change, today) {
  const { format, model } = await parseDocument(doc), task = model.tasks.find(item => item.id === id);
  if (!task) throw new Error('That task is no longer there.');
  if (change.kind === 'renew' && !task.recurrence) throw new Error('Only a repeating task is renewed. Tick it instead.');
  if (change.kind === 'renew' && !EDIT_KINDS[format].has('renew')) throw new Error(`Repeating tasks cannot be renewed in ${formatLabel(format)} lists here, because formats differ on what happens next. Edit the source instead.`);
  if (!EDIT_KINDS[format].has(editKind(change))) throw new Error(`${formatLabel(format)} lists cannot have this edit made here. Edit the source instead.`);
  if (change.kind === 'status' && change.value !== 'active' && task.recurrence) throw new Error('Repeating tasks cannot be ticked here yet, because formats differ on what happens next. Edit the source instead.');
  if (change.kind === 'note' && (typeof change.value !== 'string' || !change.value.trim() || /[\r\n]/.test(change.value))) throw new Error('A note must be one line of text.');
  const wanted = change.kind === 'after' ? model.tasks.find(item => item.key === change.value) : null;
  if (change.kind === 'after' && (!wanted || wanted.id === id)) throw new Error(wanted ? 'A task cannot wait for itself.' : `No task is named “${change.value}”.`);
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
    const same = (property, empty, wanted) => JSON.stringify(now[property]) === JSON.stringify(wanted) && plain({ ...task, [property]: empty }) === plain({ ...now, [property]: empty });
    if (change.kind === 'due') target = same('due', null, change.value);
    else if (change.kind === 'start') target = same('start', null, change.value);
    else if (change.kind === 'after') { const other = before.tasks.find(item => item.key === change.value); target = same('dependsOn', [], [...task.dependsOn, { id: other.id, type: 'FS', lag: 0 }]); }
    else if (change.kind === 'who') target = same('assignees', [], change.value);
    else if (change.kind === 'note') target = same('notes', '', task.notes ? `${task.notes}\n${change.value.trim()}` : change.value.trim());
    else {
      const rest = item => plain({ ...item, status: null, done: null });
      target = (change.kind === 'renew' ? now.status === 'done' && now.done === today : now.status === change.value) && rest(task) === rest(now);
    }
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
