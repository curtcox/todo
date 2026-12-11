import { field } from '../markdown/edit.js';
// Ticking a todo.txt task moves its priority to a pri: tag, as the format's
// clients do; unticking restores it.
export function editTodotxt(src, task, change, today) {
  const { source } = task;
  if (change.kind === 'due') return field(src, source, 'due', change.value, 'due:');
  const created = task.created ? `${task.created} ` : '';
  if (change.value === 'done') return [{ ...source.prefix, text: `x ${today} ${created}` }, ...(task.priority && !source.fields.pri ? [{ from: source.end, to: source.end, text: ` pri:${task.priority}` }] : [])];
  return [{ ...source.prefix, text: `${task.priority ? `(${task.priority}) ` : ''}${created}` }, ...field(src, source, 'pri', null)];
}
