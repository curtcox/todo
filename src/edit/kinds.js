// Every kind of quick edit, for a change { kind, value }:
//   value    what the change's value is
//   wants    (task, value, { tasks, today }) → what the edited task must read back
//            as. Everything else about it, and every other task, must be as it was.
//   loose    fields an edit may also change, because formats differ on them
//   refusal  (task, value, { tasks }) → why this task cannot be edited so, or null
//   missing  (task, format label) → what to say where a format cannot make the edit
// A new kind is added here, in EDIT_KINDS for each format that offers it, and in
// those formats' editors. The reading back in index.js must never be weakened.
const TICKING = 'because formats differ on what happens next. Edit the source instead.';
const notRepeating = task => task.recurrence ? null : 'Only a repeating task is renewed. Tick it instead.';
const named = (name, tasks) => tasks.find(item => item.key === name);

export const KINDS = Object.freeze({
  status: {
    value: 'done, open, active or cancelled',
    wants: (_task, value) => ({ status: value }),
    loose: ['done'],
    refusal: (task, value) => value !== 'active' && task.recurrence ? `Repeating tasks cannot be ticked here yet, ${TICKING}` : null,
  },
  due: { value: 'a date, or null for none', wants: (_task, value) => ({ due: value }) },
  start: { value: 'a date, or null for none', wants: (_task, value) => ({ start: value }) },
  after: {
    value: 'the name of a task in the same list, to wait for',
    wants: (task, value, { tasks }) => ({ dependsOn: [...task.dependsOn, { id: named(value, tasks).id, type: 'FS', lag: 0 }] }),
    refusal: (task, value, { tasks }) => {
      const other = named(value, tasks);
      return !other ? `No task is named “${value}”.` : other.id === task.id ? 'A task cannot wait for itself.' : null;
    },
  },
  who: { value: 'the names it is assigned to', wants: (_task, value) => ({ assignees: value }) },
  note: {
    value: 'one line to add to its notes',
    wants: (task, value) => ({ notes: task.notes ? `${task.notes}\n${value.trim()}` : value.trim() }),
    refusal: (_task, value) => typeof value !== 'string' || !value.trim() || /[\r\n]/.test(value) ? 'A note must be one line of text.' : null,
  },
  // Ticks a repeating task again: done, today.
  renew: {
    value: 'nothing',
    wants: (_task, _value, { today }) => ({ status: 'done', done: today }),
    refusal: notRepeating,
    missing: (task, label) => notRepeating(task) ?? `Repeating tasks cannot be renewed in ${label} lists here, ${TICKING}`,
  },
});
