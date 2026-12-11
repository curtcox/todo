import { emptyTask } from '../../model/task.js';
import { TASK_FIELDS, readField, assignFields } from '../fields.js';
import { toDay, fromDay, weekday, isDate, addDays } from '../../model/dates.js';
// [x]it! 1.1, https://github.com/jotaen/xit: checkboxes at the start of a line,
// grouped by blank lines under optional titles.
const BOXES = { ' ': 'open', x: 'done', '@': 'active', '~': 'cancelled', '?': 'question' };
const DUE = /(?<![-\w])-> (\d{4}(?:-\d\d(?:-\d\d)?|\/\d\d(?:\/\d\d)?|[-/][WQ]\d\d?)?)(?![\p{L}\p{N}_/-])/gu;
const TAG = /(?<![\p{L}\p{N}_/#&-])#([\p{L}\p{N}_-]+)(?:=("[^"\n]*"|'[^'\n]*'|[\p{L}\p{N}_-]*))?/gu;
const SPECS = { ...TASK_FIELDS, p: ['parentKey', text => text] };
delete SPECS.due;

export function xit(src) {
  const result = { title: null, sections: [], tasks: [], people: [], diagnostics: [] };
  const lines = src.split('\n');
  let section = null, inGroup = false, offset = 0, item = null;
  const items = [];
  lines.forEach((raw, at) => {
    const from = offset, line = at + 1, text = raw.trimEnd();
    offset += raw.length + 1;
    if (!text) { inGroup = false; section = null; item = null; return; }
    const box = /^\[([ x@~?])\](?: |$)/.exec(raw.replace(/\r$/, ''));
    if (box) { item = { box: box[1], line, endLine: line, from, start: from + 3, to: from + Math.max(3, text.length), section }; items.push(item); inGroup = true; }
    else if (item && /^ {4}/.test(raw)) { item.endLine = line; item.to = from + text.length; }
    else { item = null; if (!inGroup && !/^[\s[]/.test(text)) { result.sections.push({ title: text, level: 2, line }); section = result.sections.length - 1; } }
    if (!box) inGroup ||= Boolean(text);
  });
  for (const { box, line, endLine, from, start, to, section: group } of items) {
    const warn = message => result.diagnostics.push({ severity: 'warning', line, message });
    const text = src.slice(start, to), cuts = [], fields = [], spans = {};
    const task = { ...emptyTask(), status: BOXES[box], section: group };
    const priority = /^ +(\.*!+|!+\.*|\.+)(?=\s|$)/.exec(text);
    if (priority) { task.priority = priority[1].replaceAll('.', '') || null; cuts.push([0, priority[0].length]); }
    const span = match => ({ from: start + match.index, to: start + match.index + match[0].length });
    for (const match of text.matchAll(DUE)) {
      const date = lastDay(match[1].replaceAll('/', '-'));
      if (!date) { warn(`“${match[0]}” is not a real date, so it is read as text.`); continue; }
      task.due = date; spans.due = span(match); cuts.push([match.index, match.index + match[0].length]);
      break;
    }
    const tags = [];
    for (const match of text.matchAll(TAG)) {
      const name = match[1].toLowerCase(), value = match[2]?.replace(/^(["'])(.*)\1$/, '$2');
      const read = value ? readField(SPECS, name, match[0], value) : null;
      if (read && !read.error) { fields.push({ ...read, ...span(match) }); spans[name] ??= span(match); cuts.push([match.index, match.index + match[0].length]); continue; }
      if (read?.error) warn(read.error.replace('read as text', 'read as a tag'));
      task.tags.push(value ? `${name}=${value}` : name); tags.push([match.index, match.index + match[0].length]);
    }
    assignFields(task, fields, warn);
    // Tags at the end are chips only; those within a sentence stay in it too.
    const blank = list => { let out = text; for (const [a, b] of list) out = out.slice(0, a) + ' '.repeat(b - a) + out.slice(b); return out; };
    let shown = blank(cuts);
    for (const [a, b] of tags.reverse()) { if (shown.slice(b).trim()) break; shown = shown.slice(0, a); }
    result.tasks.push({ ...task, title: shown.replace(/\s+/g, ' ').trim(), source: { line, endLine, from, box: from + 1, end: to, fields: spans } });
  }
  return result;
}
// A period's last day: 2027, 2027-03, 2027-W09, 2027-Q1 or 2027-03-14.
export function lastDay(text) {
  const year = text.slice(0, 4), rest = text.slice(5);
  if (!rest) return `${year}-12-31`;
  if (/^W\d\d$/.test(rest)) {
    const number = Number(rest.slice(1)), first = `${year}-01-04`;
    const thursday = fromDay(toDay(first) - weekday(first) + 3 + (number - 1) * 7);
    return number > 0 && thursday.startsWith(year) ? addDays(thursday, 3) : null;
  }
  const quarter = /^Q([1-4])$/.exec(rest), month = quarter ? Number(quarter[1]) * 3 : /^\d\d$/.test(rest) ? Number(rest) : null;
  if (month !== null) return month >= 1 && month <= 12 ? new Date(Date.UTC(Number(year), month, 0)).toISOString().slice(0, 10) : null;
  return isDate(text) ? text : null;
}
