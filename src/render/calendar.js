import { h } from './dom.js';
import { WEEKDAYS, addDays, weekday } from '../model/dates.js';
import { at, isClosed } from './shared.js';
// A month of due dates and completions. The month shown is the reader's, not the document's.
const monthOf = date => date.slice(0, 7), move = (month, by) => { const [year, number] = month.split('-').map(Number); return new Date(Date.UTC(year, number - 1 + by, 1)).toISOString().slice(0, 7); };
const label = (date, options) => new Intl.DateTimeFormat(undefined, { timeZone: 'UTC', ...options }).format(new Date(`${date}T00:00:00Z`));
export function renderCalendar(view, ui) {
  const month = ui.month ?? monthOf(view.today), first = `${month}-01`, shift = view.weekStart === 0 ? 1 : 0;
  const start = addDays(first, -((weekday(first) + shift) % 7)), entries = new Map();
  const add = (date, entry) => (entries.get(date) ?? entries.set(date, []).get(date)).push(entry);
  for (const task of view.matching) {
    if (task.done) add(task.done, { task, kind: 'done' });
    else if (task.due) add(task.due, { task, kind: isClosed(task) ? 'done' : task.overdue ? 'overdue' : 'due' });
  }
  const WORDS = { done: 'done', overdue: 'overdue', due: 'due' }, MARKS = { done: '✓ ', overdue: '! ', due: '' };
  const day = date => { const list = entries.get(date) ?? [];
    return h('li', { className: `td-day${monthOf(date) === month ? '' : ' is-outside'}${date === view.today ? ' is-today' : ''}${list.length ? '' : ' is-empty'}` },
      h('time', { datetime: date, className: 'td-date', 'aria-label': label(date, { dateStyle: 'full' }) + (date === view.today ? ', today' : '') }, h('span', { className: 'td-date-long' }, label(date, { weekday: 'short', month: 'short', day: 'numeric' })), h('span', { className: 'td-date-short' }, String(Number(date.slice(8))))),
      list.length ? h('ul', { className: 'td-list' }, list.map(({ task, kind }) => h('li', {}, h('button', { type: 'button', className: `td-entry is-${kind}`, dataset: { ...at(task.source), goto: 'true' }, title: `${task.title} (${WORDS[kind]})` }, MARKS[kind], task.title, h('span', { className: 'td-sr' }, ` (${WORDS[kind]})`))))) : null); };
  const last = addDays(`${move(month, 1)}-01`, -1), days = [];
  for (let date = start; date <= last || days.length % 7; date = addDays(date, 1)) days.push(date);
  const go = (to, name, text) => h('button', { type: 'button', dataset: { month: to, keep: name }, 'aria-label': name }, text);
  const dated = [...entries.keys()].filter(date => monthOf(date) === month).length;
  return h('div', { className: 'td-calendar' },
    h('div', { className: 'td-calendar-nav' }, go(move(month, -1), 'Previous month', '‹'), go(monthOf(view.today), 'Today: This month', 'Today'), go(move(month, 1), 'Next month', '›'), h('h4', { 'aria-live': 'polite' }, label(first, { month: 'long', year: 'numeric' }))),
    h('div', { className: 'td-weekdays', 'aria-hidden': 'true' }, WEEKDAYS.map((_, index) => h('span', {}, WEEKDAYS[(index + 7 - shift) % 7]))),
    h('ol', { className: 'td-month' }, days.map(day)),
    dated ? null : h('p', { className: 'td-empty' }, 'Nothing is dated this month.'));
}
