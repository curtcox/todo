import { createDialog, element } from '../vendor/fragment-kit-v0.11.0/src/index.js';
// A small dialog that sets or clears one task's due date.
export function createDuePicker({ onPick }) {
  const dialog = createDialog('Due date', { id: 'due-dialog' });
  const title = element('p'), input = element('input', null, { type: 'date', id: 'due-date', 'aria-label': 'Due date' });
  const set = element('button', 'Set', { type: 'submit', id: 'due-set' }), clear = element('button', 'No due date', { type: 'button', id: 'due-clear' });
  const form = element('form', null, { className: 'td-due-form' });
  form.append(input, set, clear); dialog.body.append(title, form);
  let task = null;
  const pick = value => { dialog.dialog.close(); if (task && value !== task.due) onPick(task.id, value); };
  // Dialog forms may not submit under the page's content policy; this one never does.
  form.addEventListener('submit', event => { event.preventDefault(); if (input.value) pick(input.value); });
  clear.onclick = () => pick(null);
  return { dialog, open(next) { task = next; title.textContent = task.title; input.value = task.due ?? ''; clear.hidden = !task.due; dialog.open(); input.focus(); } };
}
