import { emptyTask } from '../../model/task.js';
import { isDate, toDay, fromDay } from '../../model/dates.js';
// Mermaid Gantt charts. Dates that Mermaid works out, such as `after a, 3d`,
// are worked out here the same way; an end date is the day after the last day.
const TAGS = new Set(['done', 'active', 'crit', 'milestone', 'vert']);
const SETTING = /^(?:axisFormat|tickInterval|todayMarker|topAxis|weekday|weekend|displayMode|accTitle|accDescr|click|includes)\b/;
const UNIT = { ms: 1 / 86400000, s: 1 / 86400, m: 1 / 1440, h: 1 / 24, d: 1, w: 7, M: null, y: null };

export function mermaid(src) {
  const result = { title: null, sections: [], tasks: [], people: [], diagnostics: [] }, rows = [], byKey = new Map();
  let offset = 0, section = null, started = false, front = /^---\s*$/.test(src.split('\n', 1)[0]), inclusive = false, format = 'YYYY-MM-DD', excludes = false;
  src.split('\n').forEach((raw, at) => {
    const from = offset, line = at + 1, text = raw.trim(), lead = raw.length - raw.trimStart().length;
    offset += raw.length + 1;
    const warn = message => result.diagnostics.push({ severity: 'warning', line, message });
    if (front) { const title = /^title:\s*(.+)$/.exec(text); if (title) result.title = title[1].replace(/^(["'])(.*)\1$/, '$2'); if (at && text === '---') front = false; return; }
    if (!text || text.startsWith('%%')) return;
    if (!started) { started = /^gantt\b/.test(text); return; }
    const word = /^(title|section|dateFormat|excludes)\s+(.*)$/.exec(text);
    if (word?.[1] === 'title') { result.title = word[2]; return; }
    if (word?.[1] === 'section') { result.sections.push({ title: word[2].replace(/:$/, '').trim(), level: 2, line }); section = result.sections.length - 1; return; }
    if (word?.[1] === 'dateFormat') { format = word[2].trim(); if (!format.startsWith('YYYY-MM-DD')) warn(`The date format “${format}” is not understood; only YYYY-MM-DD is.`); return; }
    if (word?.[1] === 'excludes') { if (!excludes) result.diagnostics.push({ severity: 'info', line, message: 'Excluded days are not left out here, so some dates may be earlier than Mermaid’s.' }); excludes = true; return; }
    if (/^inclusiveEndDates\b/.test(text)) { inclusive = true; return; }
    if (SETTING.test(text)) return;
    const match = /^([^:]+?)\s*:(.*)$/.exec(text);
    if (!match) { warn('This line is not a task, so it is ignored.'); return; }
    const dataAt = from + lead + text.length - match[2].length, parts = [];
    for (const part of match[2].matchAll(/[^,]+/g)) { const value = part[0].trim(); if (value) { const start = dataAt + part.index + part[0].indexOf(value); parts.push({ value, from: start, to: start + value.length }); } }
    const tags = {};
    while (parts.length && TAGS.has(parts[0].value)) { const part = parts.shift(); tags[part.value] = part; }
    const [id, start, end] = parts.length >= 3 ? parts : parts.length === 2 ? [null, ...parts] : [null, null, parts[0]];
    const task = { ...emptyTask(), key: id?.value ?? null, title: match[1].trim(), section, status: tags.done ? 'done' : tags.active ? 'active' : 'open', priority: tags.crit ? 'high' : null,
      tags: ['milestone', 'vert'].filter(name => tags[name]), source: { line, endLine: line, from, data: dataAt, tag: tags.done ?? tags.active ?? null, done: tags.done ?? null, endSpan: end ?? null, editable: format.trim() === 'YYYY-MM-DD', inclusive } };
    // Where a done tag's comma and spaces end, so removing it leaves no gap.
    for (const { value } of [start].filter(Boolean)) { const after = /^after\s+(.+)$/.exec(value); if (after) task.after = after[1].split(/\s+/).map(key => ({ key, lag: 0 })); }
    const row = { task, start: start?.value ?? null, end: end?.value ?? null, previous: rows.at(-1) ?? null, inclusive, warn, milestone: Boolean(tags.milestone) };
    rows.push(row); if (task.key !== null && !byKey.has(task.key)) byKey.set(task.key, row);
    result.tasks.push(task);
  });
  for (const row of rows) {
    const { from, to } = resolve(row, byKey);
    if (row.milestone) { if (from !== null) row.task.due = fromDay(Math.floor(from)); continue; }
    if (from !== null) row.task.start = fromDay(Math.floor(from));
    if (to !== null) row.task.due = fromDay(Math.max(Math.ceil(to) - 1, from === null ? -Infinity : Math.floor(from)));
  }
  return result;
}
const day = text => isDate(text.slice(0, 10)) ? toDay(text.slice(0, 10)) + (/[ T](\d\d):(\d\d)/.test(text) ? Number(/[ T](\d\d)/.exec(text)[1]) / 24 + Number(/:(\d\d)/.exec(text)[1]) / 1440 : 0) : null;
// Start and end as day numbers, or null when they cannot be known.
function resolve(row, byKey) {
  if (row.range) return row.range;
  row.range = { from: null, to: null }; // what a loop sees
  let from = null, to = null;
  const latest = (text, pick, choose) => { const days = text.split(/\s+/).map(key => byKey.get(key)).filter(item => item && item !== row).map(item => resolve(item, byKey)[pick]).filter(value => value !== null); return days.length ? choose(...days) : null; };
  if (row.start === null) from = row.previous ? resolve(row.previous, byKey).to : null;
  else if (/^after\s/.test(row.start)) from = latest(row.start.replace(/^after\s+/, ''), 'to', Math.max);
  else { from = day(row.start); if (from === null) row.warn(`“${row.start}” is not a date like 2027-03-14.`); }
  const length = /^(\d+(?:\.\d+)?)(ms|[smhdwMy])$/.exec(row.end ?? '');
  if (length) {
    const amount = Number(length[1]), unit = UNIT[length[2]];
    if (from !== null) to = unit === null ? addMonths(from, length[2] === 'y' ? amount * 12 : amount) : from + amount * unit;
  } else if (/^until\s/.test(row.end ?? '')) to = latest(row.end.replace(/^until\s+/, ''), 'from', Math.min);
  else if (row.end !== null) { to = day(row.end); if (to === null) row.warn(`“${row.end}” is not a date or a length like 3d.`); else if (row.inclusive) to += 1; }
  return row.range = { from, to };
}
function addMonths(value, months) { const date = new Date(Math.floor(value) * 86400000); date.setUTCMonth(date.getUTCMonth() + Math.round(months)); return date.getTime() / 86400000; }
