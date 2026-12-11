import { emptyTask, emptyPerson } from '../../model/task.js';
import { TASK_FIELDS, PERSON_FIELDS, readField, assignFields } from '../fields.js';
import { checkImageURL } from '../../model/images.js';
import { isDate, toDay, fromDay } from '../../model/dates.js';
import { readLines, unescape, textList } from './lines.js';
// iCalendar to-dos (VTODO) and availability (VAVAILABILITY, RFC 7953). Times of
// day are ignored, except in availability.
const STATUS = { 'NEEDS-ACTION': 'open', 'IN-PROCESS': 'active', COMPLETED: 'done', CANCELLED: 'cancelled' };
const TEMPORAL = { FINISHTOSTART: 'FS', STARTTOSTART: 'SS', FINISHTOFINISH: 'FF', STARTTOFINISH: 'SF' };
const DAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
const dateOf = text => { const date = `${text.slice(0, 4)}-${text.slice(4, 6)}-${text.slice(6, 8)}`; return /^\d{8}(?:T\d{6}Z?)?$/.test(text) && isDate(date) ? date : null; };
// A duration in hours.
function hoursOf(text) {
  const match = /^([+-]?)P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:\d+S)?)?$/.exec(text);
  if (!match) return null;
  const [, sign, weeks = 0, days = 0, hours = 0, minutes = 0] = match;
  return (sign === '-' ? -1 : 1) * (Number(weeks) * 168 + Number(days) * 24 + Number(hours) + Number(minutes) / 60);
}
const minutesOf = text => /T(\d\d)(\d\d)/.test(text) ? Number(/T(\d\d)/.exec(text)[1]) * 60 + Number(/T\d\d(\d\d)/.exec(text)[1]) : null;

export function ical(src) {
  const result = { title: null, sections: [], tasks: [], people: [], diagnostics: [] };
  const open = [], byUID = new Map(), sections = new Map();
  let other = 0;
  for (const line of readLines(src)) {
    const top = open.at(-1);
    if (line.name === 'BEGIN') { open.push({ type: line.value.toUpperCase(), lines: [], parts: [], begin: line }); continue; }
    if (line.name === 'END') {
      const block = open.pop();
      if (!block) continue;
      block.end = line;
      if (block.type === 'VTODO') todo(block); else if (block.type === 'AVAILABLE') open.at(-1)?.parts.push(block); else if (block.type === 'VAVAILABILITY') person(block);
      else if (['VEVENT', 'VJOURNAL'].includes(block.type)) other++;
      continue;
    }
    if (top?.type === 'VCALENDAR' && (line.name === 'X-WR-CALNAME' || line.name === 'NAME')) result.title ??= unescape(line.value);
    top?.lines.push(line);
  }
  if (open.length) result.diagnostics.push({ severity: 'error', line: open.at(-1).begin.line, message: `BEGIN:${open.at(-1).type} has no END, so it is not shown.` });
  if (other) result.diagnostics.push({ severity: 'info', line: null, message: `${other} calendar ${other === 1 ? 'entry that is not a task is' : 'entries that are not tasks are'} not shown.` });
  // Relations stated on the other task.
  for (const task of result.tasks) {
    for (const { kind, key, type, lag } of task.relations) {
      const target = byUID.get(key);
      if (!target) { result.diagnostics.push({ severity: 'warning', line: task.source.line, message: `No task has the UID “${key}”.` }); continue; }
      if (kind === 'child') target.parentKey ??= task.key; else target.after.push({ key: task.key, type, lag });
    }
    delete task.relations;
  }
  return result;

  function todo({ lines, begin, end }) {
    if (lines.some(line => line.name === 'RECURRENCE-ID')) return; // one changed repeat of another task
    const task = { ...emptyTask(), relations: [], source: { line: begin.line, endLine: end.line, from: begin.from, endAt: end.from, lines: {}, fields: {} } }, fields = [];
    const warn = (line, message) => result.diagnostics.push({ severity: 'warning', line: line.line, message });
    let percent = null, status = null, length = null;
    for (const line of lines) {
      const { name, params, value } = line, span = { head: line.head, value, from: line.from, to: line.to, next: line.next };
      task.source.lines[name] ??= span;
      const date = () => { const read = dateOf(value); if (!read) warn(line, `“${value}” is not a date, so it is ignored.`); return read; };
      const own = (key, text = unescape(value)) => { const read = readField(TASK_FIELDS, key, `${name}:${text}`, text); if (read?.error) warn(line, read.error.replace('read as text', 'ignored')); else if (read) fields.push({ ...read, from: line.from }); };
      switch (name) {
        case 'UID': task.key = value; break;
        case 'SUMMARY': task.title = unescape(value).replace(/\s+/g, ' ').trim(); break;
        case 'DESCRIPTION': task.notes = unescape(value).trim(); break;
        case 'STATUS': status = STATUS[value.toUpperCase()] ?? null; break;
        case 'PERCENT-COMPLETE': percent = Number(value); break;
        case 'COMPLETED': task.done = date(); break;
        case 'DUE': task.due = date(); break;
        case 'DTSTART': task.start = date(); break;
        case 'CREATED': task.created = date(); break;
        case 'DURATION': length = hoursOf(value); break;
        case 'PRIORITY': { const level = Number(value); task.priority = level >= 1 && level <= 4 ? 'high' : level === 5 ? 'medium' : level >= 6 && level <= 9 ? 'low' : null; break; }
        case 'CATEGORIES': task.tags.push(...textList(value)); break;
        case 'RRULE': task.recurrence = value; break;
        case 'ESTIMATED-DURATION': task.estimate = hoursOf(value); break;
        case 'ATTENDEE': task.assignees.push(params.CN ?? value.replace(/^mailto:/i, '')); break;
        case 'X-TODO-NEEDS': own('needs'); break;
        case 'X-TODO-GIVES': own('gives'); break;
        case 'X-TODO-SECTION': { const title = unescape(value); if (!sections.has(title)) { sections.set(title, result.sections.length); result.sections.push({ title, level: 2, line: line.line }); } task.section = sections.get(title); break; }
        case 'X-TODO-WAITS-FOR-PARTS': task.waitsForParts = value.toUpperCase() === 'TRUE'; break;
        case 'IMAGE': case 'ATTACH': {
          if (name === 'ATTACH' && !/^image\//i.test(params.FMTTYPE ?? '')) break;
          const checked = checkImageURL(value);
          if (checked.ok) task.images.push({ url: checked.url, alt: params['X-TODO-ALT'] ?? '' }); else warn(line, checked.message);
          break;
        }
        case 'RELATED-TO': {
          const type = (params.RELTYPE ?? 'PARENT').toUpperCase(), lag = Math.round((hoursOf(params.GAP ?? '') ?? 0) / 24);
          if (type === 'PARENT') task.parentKey ??= value;
          else if (type === 'DEPENDS-ON') task.after.push({ key: value, lag: 0 });
          else if (type === 'CHILD') task.relations.push({ kind: 'child', key: value });
          else if (TEMPORAL[type]) task.relations.push({ kind: 'before', key: value, type: TEMPORAL[type], lag });
          break;
        }
      }
    }
    task.status = status ?? (task.done || percent === 100 ? 'done' : percent > 0 ? 'active' : 'open');
    if (!task.due && task.start && length !== null) task.due = fromDay(toDay(task.start) + Math.max(0, Math.ceil(length / 24) - 1));
    assignFields(task, fields, message => warn(begin, message));
    if (task.key !== null && !byUID.has(task.key)) byUID.set(task.key, task);
    result.tasks.push(task);
  }
  function person({ lines, parts, begin, end }) {
    const find = name => lines.find(line => line.name === name), key = find('X-TODO-PERSON')?.value ?? find('ORGANIZER')?.params.CN;
    if (!key) return;
    const person = { ...emptyPerson(), key: key.trim().replace(/[^\w-]+/g, '-'), title: unescape(find('SUMMARY')?.value ?? ''), source: { line: begin.line, endLine: end.line } }, fields = [];
    const warn = message => result.diagnostics.push({ severity: 'warning', line: begin.line, message });
    for (const [name, field] of [['X-TODO-CAN', 'can'], ['X-TODO-AWAY', 'away'], ['IMAGE', 'img']]) for (const line of lines.filter(item => item.name === name)) {
      const read = readField(PERSON_FIELDS, field, `${name}:${line.value}`, field === 'img' ? line.value : unescape(line.value));
      if (read?.error) warn(read.error.replace('read as text', 'ignored')); else fields.push({ ...read, from: line.from });
    }
    assignFields(person, fields, warn);
    for (const part of parts) {
      const get = name => part.lines.find(line => line.name === name)?.value ?? '';
      const from = minutesOf(get('DTSTART')), length = get('DURATION') ? hoursOf(get('DURATION')) * 60 : null, rule = get('RRULE').toUpperCase();
      let to = length === null ? minutesOf(get('DTEND')) : from + length;
      if (to === 0) to = 1440;
      const start = dateOf(get('DTSTART')), days = /BYDAY=([A-Z,]+)/.exec(rule)?.[1].split(',').map(name => DAYS.indexOf(name));
      const when = /FREQ=DAILY/.test(rule) ? DAYS.map((_, index) => index) : /FREQ=WEEKLY/.test(rule) && start ? days ?? [(toDay(start) + 3) % 7] : null;
      if (!when || when.includes(-1) || from === null || to === null || to <= from || to > 1440) { warn('Only availability that repeats every week, within a day, is understood. Another kind is ignored.'); continue; }
      (person.free ??= []).push(...when.map(value => ({ day: value, hours: (to - from) / 60, from, to })));
    }
    result.people.push(person);
  }
}
