import { emptyTask } from '../../model/task.js';
import { TASK_FIELDS, readField, assignFields, nearMiss } from '../fields.js';
// todo.txt, with topydo's id:, p: and t: tags and this app's extensions.
const any = text => text;
const SPECS = { ...TASK_FIELDS, id: ['key', any], p: ['parentKey', any], t: TASK_FIELDS.start, rec: ['recurrence', any], pri: ['priority', text => { if (!/^[A-Z]$/.test(text)) throw new Error('is not a priority letter'); return text; }] };
// Other tools add their own keys (h:1, uid:), so only fields whose values are
// checked are suggested for a misspelled key.
const CHECKED = Object.keys(SPECS).filter(name => SPECS[name][1] !== any);
const DATE = String.raw`\d{4}-\d\d-\d\d`;
const DONE = new RegExp(`^x (?:(${DATE}) )?(?:(${DATE}) )?`), OPEN = new RegExp(`^(?:\\(([A-Z])\\) )?(?:(${DATE}) )?`);

export function todotxt(src) {
  const tasks = [], diagnostics = [];
  let offset = 0;
  src.split('\n').forEach((raw, index) => {
    const from = offset, line = index + 1, text = raw.trimEnd();
    offset += raw.length + 1;
    if (!text) return;
    const warn = message => diagnostics.push({ severity: 'warning', line, message });
    const finished = DONE.exec(text), match = finished ?? OPEN.exec(text);
    const task = { ...emptyTask(), status: finished ? 'done' : 'open' };
    if (finished) [, task.done = null, task.created = null] = match; else [, task.priority = null, task.created = null] = match;
    const words = [], fields = [], spans = {};
    for (const word of text.slice(match[0].length).matchAll(/\S+/g)) {
      const colon = word[0].indexOf(':'), read = colon > 0 && readField(SPECS, word[0].slice(0, colon), word[0], word[0].slice(colon + 1));
      const at = from + match[0].length + word.index, span = { from: at, to: at + word[0].length };
      if (read?.error) warn(read.error);
      if (read === null) { const meant = nearMiss(word[0], SPECS, CHECKED); if (meant) warn(`“${word[0]}” is not a field. Did you mean “${meant}”?`); }
      if (read && !read.error) { fields.push({ ...read, ...span }); spans[read.key] ??= span; }
      else if (/^[+@]\S/.test(word[0])) task.tags.push(word[0]);
      else words.push(word[0]);
    }
    assignFields(task, fields, warn);
    tasks.push({ ...task, title: words.join(' '), source: { line, endLine: line, from, prefix: { from, to: from + match[0].length }, end: from + text.length, fields: spans } });
  });
  // As in topydo, a task waits for the tasks that name it as their parent.
  const parents = new Set(tasks.map(task => task.parentKey).filter(Boolean));
  for (const task of tasks) if (parents.has(task.key)) task.waitsForParts = true;
  return { title: null, sections: [], tasks, people: [], diagnostics };
}
