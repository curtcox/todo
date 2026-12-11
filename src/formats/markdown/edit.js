// Edits to Markdown checklists, as replacements in the source text.
const DATED = { tasklines: { due: 'due:', done: 'done:' }, gfm: { due: 'due:' }, obsidian: { due: '📅 ', done: '✅ ' } };
export const markdownEditor = flavor => (src, task, change, today) => {
  const { source } = task, marks = DATED[flavor];
  if (change.kind === 'due') return field(src, source, 'due', change.value, marks.due);
  const box = { from: source.box, to: source.box + 1, text: change.value === 'done' ? 'x' : ' ' };
  // Formats without completion dates only get their box ticked.
  const date = change.value === 'done' ? marks.done && today : null;
  return [box, ...(date === undefined ? [] : field(src, source, 'done', date, marks.done))];
};
// Sets, replaces or removes one field of a task.
export function field(src, source, key, value, mark, close = '') {
  const span = source.fields[key];
  if (value && span) return [{ ...span, text: mark + value + close }];
  if (value) return [{ from: source.end, to: source.end, text: ` ${mark}${value}${close}` }];
  if (!span) return [];
  let { from } = span;
  while (from > 0 && /[ \t]/.test(src[from - 1])) from--;
  return [{ from, to: span.to, text: '' }];
}
