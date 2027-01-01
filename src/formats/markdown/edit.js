// Edits to Markdown checklists, as replacements in the source text.
const DATED = { tasklines: { due: 'due:', done: 'done:' }, gfm: { due: 'due:' }, obsidian: { due: '📅 ', done: '✅ ' } };
const BOX = { done: 'x', open: ' ', active: '/', cancelled: '-' };
function box(src, source, value, today, marks) {
  // Formats without completion dates only get their box ticked.
  const date = value === 'done' ? marks.done && today : null;
  return [{ from: source.box, to: source.box + 1, text: BOX[value] }, ...(date === undefined ? [] : field(src, source, 'done', date, marks.done))];
}
// Kind of edit (see KINDS) → (src, source, value, today, marks) → replacements.
const EDITS = {
  status: box,
  renew: (src, source, _value, today, marks) => box(src, source, 'done', today, marks),
  due: (src, source, value, _today, marks) => field(src, source, 'due', value, marks.due),
  start: (src, source, value) => field(src, source, 'start', value, 'start:'),
  // after: may be repeated, so another one is added rather than the first rewritten.
  after: (_src, source, value) => [{ from: source.end, to: source.end, text: ` after:${value}` }],
  who: (src, source, value) => field(src, source, 'who', value.join(','), 'who:'),
  note: (src, source, value) => [note(src, source, value.trim())],
};
export const markdownEditor = flavor => (src, { source }, change, today) => EDITS[change.kind](src, source, change.value, today, DATED[flavor]);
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

const newline = src => src.includes('\r\n') ? '\r\n' : '\n';
// Where a line's text ends, before its line break.
function lineEnd(src, line) {
  let at = 0;
  for (let count = 1; count < line && at >= 0; count++) at = src.indexOf('\n', at) + 1 || -1;
  let end = src.indexOf('\n', at);
  if (end < 0) end = src.length;
  return src[end - 1] === '\r' ? end - 1 : end;
}
// What comes before an item's box on its line: indentation and list marker.
const prefix = (src, source) => src.slice(src.lastIndexOf('\n', source.from - 1) + 1, source.from);
const under = text => text.replace(/[^\t]/g, ' ');

// A note goes after everything the task already holds, its parts included,
// indented to line up with the task's text so it reads as the task's.
function note(src, source, text) {
  const at = lineEnd(src, source.endLine);
  return { from: at, to: at, text: `${newline(src)}${under(prefix(src, source))}${text}` };
}

// Adds a task as the last part of `under`, at the end of section `section`, or at
// the end. Returns the replacement, the new task's line, and the section it should be in.
export function addMarkdownTask(src, model, { title, name = null, fields = [], under: parentId = null, section = null }) {
  const lines = src.split('\n'), text = number => (lines[number - 1] ?? '').replace(/\r$/, '');
  let after, start, expected;
  if (parentId !== null) {
    const parent = model.tasks.find(task => task.id === parentId), parts = model.tasks.filter(task => task.parent === parentId);
    after = parent.source.endLine; expected = parent.section;
    start = parts.length ? prefix(src, parts.at(-1).source) : `${under(prefix(src, parent.source))}- `;
  } else {
    const from = section === null ? 0 : model.sections[section].line, to = section === null ? lines.length + 1 : model.sections[section + 1]?.line ?? lines.length + 1;
    after = from;
    for (let number = to - 1; number > from; number--) if (text(number).trim()) { after = number; break; }
    expected = section ?? (model.sections.findLastIndex(item => item.line <= after) === -1 ? null : model.sections.findLastIndex(item => item.line <= after));
    const last = model.tasks.filter(task => task.parent === null && task.section === expected && task.source.line <= after).at(-1);
    start = last ? prefix(src, last.source) : '- ';
  }
  const line = `${start}[ ] ${title.trim()}${name ? ` ^${name}` : ''}${fields.length ? ` ${fields.join(' ')}` : ''}`;
  if (after === 0) return { edit: { from: 0, to: 0, text: line + newline(src) }, line: 1, section: expected };
  // Leave a blank line after a heading or a paragraph, but not inside a list.
  const blank = parentId === null && !/^\s|^(?:[-*+]|\d{1,9}[.)])\s/.test(text(after));
  const at = lineEnd(src, after), eol = newline(src);
  return { edit: { from: at, to: at, text: `${eol}${blank ? eol : ''}${line}` }, line: after + (blank ? 2 : 1), section: expected };
}
