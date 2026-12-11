import { outline, nameTasks, level, interval, oneLine } from './shared.js';
import { escape, fold } from '../formats/ical/lines.js';
import { addDays } from '../model/dates.js';
const plain = date => date.replaceAll('-', ''), DAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
const duration = hours => { const minutes = Math.round(hours * 60), h = Math.floor(minutes / 60), m = minutes % 60; return `PT${h ? `${h}H` : ''}${m || !h ? `${m}M` : ''}`; };
const days = count => `${count < 0 ? '-' : ''}P${Math.abs(count)}D`;
const quoted = items => items.map(item => /[\s,]/.test(item) ? `"${item}"` : item).join(',');
const FREQ = { d: 'DAILY', w: 'WEEKLY', m: 'MONTHLY', y: 'YEARLY' }, RELTYPE = { FS: 'FINISHTOSTART', SS: 'STARTTOSTART', FF: 'FINISHTOFINISH', SF: 'STARTTOFINISH' };

export function toIcal(model, { stamp }) {
  const names = nameTasks(model, { all: true, valid: /^\S+$/ }), lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//todo//todo//EN'], add = (name, value) => { if (value !== null && value !== undefined && value !== '' && value !== false) lines.push(`${name}:${value}`); };
  if (model.title) add('X-WR-CALNAME', escape(oneLine(model.title)));
  const image = ({ url, alt }) => lines.push(`IMAGE;VALUE=URI${alt ? `;X-TODO-ALT="${alt.replace(/["\n]/g, '')}"` : ''}:${url}`);
  for (const person of model.people) {
    lines.push('BEGIN:VAVAILABILITY', `UID:person-${person.key}`, `DTSTAMP:${stamp}`);
    add('X-TODO-PERSON', person.key); add('SUMMARY', person.title && escape(person.title)); add('X-TODO-CAN', person.can.length > 0 && escape(quoted(person.can))); add('X-TODO-AWAY', person.away.length > 0 && escape(person.away.map(({ from, to }) => `${from}..${to}`).join(',')));
    person.images.forEach(image);
    person.free?.forEach(({ day, from = 540, to = 1020 }, index) => {
      const date = addDays('2024-01-01', day), time = minutes => `${plain(minutes === 1440 ? addDays(date, 1) : date)}T${String(Math.floor(minutes % 1440 / 60)).padStart(2, '0')}${String(minutes % 60).padStart(2, '0')}00`;
      lines.push('BEGIN:AVAILABLE', `UID:person-${person.key}-${index}`, `DTSTAMP:${stamp}`, `DTSTART:${time(from)}`, `DTEND:${time(to)}`, `RRULE:FREQ=WEEKLY;BYDAY=${DAYS[day]}`, 'END:AVAILABLE');
    });
    lines.push('END:VAVAILABILITY');
  }
  for (const { title, rows } of outline(model)) for (const { task } of rows) {
    const every = interval(task.recurrence), rule = every ? `FREQ=${FREQ[every.unit]}${every.n > 1 ? `;INTERVAL=${every.n}` : ''}` : /^FREQ=/.test(task.recurrence ?? '') ? task.recurrence : null, urgent = level(task.priority);
    lines.push('BEGIN:VTODO', `UID:${names.get(task.id)}`, `DTSTAMP:${stamp}`);
    add('SUMMARY', escape(oneLine(task.title))); add('STATUS', { done: 'COMPLETED', active: 'IN-PROCESS', cancelled: 'CANCELLED' }[task.status] ?? 'NEEDS-ACTION');
    add('COMPLETED', task.done && `${plain(task.done)}T120000Z`); add('CREATED', task.created && `${plain(task.created)}T120000Z`); add('DTSTART;VALUE=DATE', task.start && plain(task.start)); add('DUE;VALUE=DATE', task.due && plain(task.due));
    add('PRIORITY', urgent && (urgent > 3 ? 1 : urgent === 3 ? 5 : 9)); add('CATEGORIES', task.tags.length > 0 && task.tags.map(escape).join(',')); add('RRULE', rule); add('ESTIMATED-DURATION', task.estimate !== null && duration(task.estimate));
    for (const name of task.assignees) lines.push(`ATTENDEE;CN=${name}:urn:todo:person:${name}`);
    add('X-TODO-NEEDS', task.needs.length > 0 && escape(quoted(task.needs))); add('X-TODO-GIVES', task.gives.length > 0 && escape(quoted(task.gives))); add('X-TODO-SECTION', title && escape(title)); add('X-TODO-WAITS-FOR-PARTS', task.waitsForParts && 'TRUE');
    if (task.parent) lines.push(`RELATED-TO:${names.get(task.parent)}`);
    // A plain dependency is stated here; one with a delay, by the task waited for (RFC 9253).
    for (const dep of task.dependsOn) if (dep.type === 'FS' && !dep.lag) lines.push(`RELATED-TO;RELTYPE=DEPENDS-ON:${names.get(dep.id)}`);
    for (const next of model.tasks) for (const dep of next.dependsOn) if (dep.id === task.id && (dep.type !== 'FS' || dep.lag)) lines.push(`RELATED-TO;RELTYPE=${RELTYPE[dep.type]}${dep.lag ? `;GAP=${days(dep.lag)}` : ''}:${names.get(next.id)}`);
    task.images.forEach(image); add('DESCRIPTION', escape(task.notes));
    lines.push('END:VTODO');
  }
  lines.push('END:VCALENDAR');
  return `${lines.map(fold).join('\n')}\n`;
}
