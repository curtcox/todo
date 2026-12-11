import { isDate, WEEKDAYS } from '../model/dates.js';
import { checkImageURL } from '../model/images.js';
// The `key:value` fields shared by Tasklines and by the extensions to other
// formats. Each reader returns a value, or throws an Error saying what is wrong.
export const NAME = String.raw`[A-Za-z][\w-]*`;
const HOURS = { m: 1 / 60, h: 1, d: 8, w: 40 };

export function splitList(text) {
  return [...text.matchAll(/(?:"[^"]*"|[^,"])+/g)].map(([item]) => item.replaceAll('"', '').trim()).filter(Boolean);
}
const list = text => { const items = splitList(text); if (!items.length) throw new Error('is empty'); return items; };
const date = text => { if (!isDate(text)) throw new Error('is not a date like 2027-03-14'); return text; };
const unique = items => [...new Set(items)];
const capabilities = text => unique(list(text).map(item => item.toLowerCase()));
function names(text) {
  return list(text).map(item => item.replace(/^@/, '')).map(item => { if (!new RegExp(`^${NAME}$`).test(item)) throw new Error(`has a bad name, “${item}”`); return item; });
}
function after(text) {
  return list(text).map(item => {
    const match = new RegExp(String.raw`^(${NAME}|\d[\w-]*?)(?:([+-]\d{1,4})([dw]))?$`).exec(item);
    if (!match) throw new Error(`has a bad task name, “${item}”`);
    return { key: match[1], lag: match[2] ? Number(match[2]) * (match[3] === 'w' ? 7 : 1) : 0 };
  });
}
function estimate(text) {
  const match = /^(\d{1,5}(?:\.\d+)?)([mhdw])$/.exec(text);
  if (!match) throw new Error('is not a length like 30m, 3h, 2d or 1w');
  return Number(match[1]) * HOURS[match[2]];
}
const every = text => { if (!/^(?:\d{1,3})?[dwmy]$/.test(text)) throw new Error('is not an interval like 2w'); return text; };
function clock(text) {
  const [hours, minutes] = text.split(':').map(Number), total = hours * 60 + minutes;
  if (minutes > 59 || total > 1440) throw new Error(`has a bad time, “${text}”`);
  return total;
}
// Weekly availability: [{ day: 0 (Monday)…6, from, to }] in minutes; a day with no times is 8 hours.
function free(text) {
  return list(text).flatMap(item => {
    const match = /^([A-Za-z]{3})(?:-([A-Za-z]{3}))?(?:\/(\d\d:\d\d)-(\d\d:\d\d))?$/.exec(item);
    const day = name => WEEKDAYS.findIndex(value => value.toLowerCase() === name.toLowerCase());
    if (!match || day(match[1]) < 0 || (match[2] && day(match[2]) < 0)) throw new Error(`has bad days, “${item}”`);
    const from = match[3] ? clock(match[3]) : null, to = match[4] ? clock(match[4]) : null;
    if (from !== null && to <= from) throw new Error(`ends before it starts, “${item}”`);
    const first = day(match[1]), last = match[2] ? day(match[2]) : first, days = [];
    for (let at = first; ; at = (at + 1) % 7) { days.push(at); if (at === last) break; }
    return days.map(value => from === null ? { day: value, hours: 8 } : { day: value, hours: (to - from) / 60, from, to });
  });
}
function away(text) {
  return list(text).map(item => {
    const [from, to = from, extra] = item.split('..');
    if (extra !== undefined || !isDate(from) || !isDate(to)) throw new Error(`has bad dates, “${item}”`);
    if (to < from) throw new Error(`ends before it starts, “${item}”`);
    return { from, to };
  });
}
function image(text) { const checked = checkImageURL(text); if (!checked.ok) throw new Error(checked.message); return [{ url: checked.url, alt: '' }]; }

// field name → [model property, reader, adds together when repeated]
export const TASK_FIELDS = {
  id: ['key', text => names(text)[0]], after: ['after', after, true],
  due: ['due', date], start: ['start', date], done: ['done', date], created: ['created', date],
  needs: ['needs', capabilities, true], gives: ['gives', capabilities, true], who: ['assignees', names, true],
  est: ['estimate', estimate], every: ['recurrence', every], img: ['images', image, true],
};
export const PERSON_FIELDS = { can: ['can', capabilities, true], free: ['free', free, true], away: ['away', away, true], img: ['images', image, true] };

// Puts read fields onto a task or person. The first of a repeated single field counts.
export function assignFields(target, fields, warn) {
  const seen = new Set();
  for (const field of [...fields].sort((a, b) => a.from - b.from)) {
    if (field.adds) { target[field.property] = unique([...target[field.property] ?? [], ...field.value]); continue; }
    if (seen.has(field.property)) { warn(`“${field.raw}” repeats a field; the first one counts.`); continue; }
    seen.add(field.property); target[field.property] = field.value;
  }
}

// Reads one `key:value` word. Returns null if the key is not a field here.
export function readField(specs, key, raw, value) {
  const spec = Object.hasOwn(specs, key) ? specs[key] : null;
  if (!spec) return null;
  try { return { key, raw, property: spec[0], value: spec[1](value), adds: Boolean(spec[2]) }; }
  catch (error) { return { error: `“${raw}” ${error.message}, so it is read as text.` }; }
}
