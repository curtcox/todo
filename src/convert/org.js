import { outline, nameTasks, letter, short, est, afterList, tagName, oneLine, noteLines, join, tidy } from './shared.js';
import { WEEKDAYS, weekday } from '../model/dates.js';
export function toOrg(model) {
  const names = nameTasks(model, { valid: /^[^\s"()]+$/ }), lines = [], statuses = new Set(model.tasks.map(task => task.status));
  if (model.title) lines.push(`#+TITLE: ${oneLine(model.title)}`);
  if (statuses.has('active') || statuses.has('cancelled')) lines.push('#+TODO: TODO STARTED | DONE CANCELLED');
  const day = date => `${date} ${WEEKDAYS[weekday(date)]}`, quoted = items => items.map(item => /,/.test(item) ? `"${item}"` : item).join(', ');
  for (const { index, title, rows } of outline(model)) {
    lines.push('');
    if (index !== null) lines.push(`* ${oneLine(title)}`);
    for (const { task, depth } of rows) {
      const every = short(task.recurrence), repeat = every ? ` +${/^\d/.test(every) ? every : `1${every}`}` : '', rank = task.priority === null ? null : /^[A-Z0-9]$/.test(task.priority) ? task.priority : letter(task.priority);
      const tags = task.tags.map(tag => tagName(tag, '_').replaceAll('-', '_')).filter(Boolean);
      lines.push(join(['*'.repeat(depth + (index === null ? 1 : 2)), { done: 'DONE', active: 'STARTED', cancelled: 'CANCELLED' }[task.status] ?? 'TODO', rank && `[#${rank}]`, oneLine(task.title), tags.length > 0 && `:${tags.join(':')}:`]));
      const plan = join([task.done && `CLOSED: [${day(task.done)}]`, task.due && `DEADLINE: <${day(task.due)}${repeat}>`, task.start && `SCHEDULED: <${day(task.start)}${task.due ? '' : repeat}>`]);
      if (plan) lines.push(plan);
      const bare = image => /^https?:[^\][]+\.(?:png|jpe?g|gif|svg|webp|avif)$/i.test(image.url), before = afterList(task, names, true);
      const properties = [['ID', names.get(task.id)], ['BLOCKER', before.length && `ids(${before.join(' ')})`], ['Effort', task.estimate !== null && (Number.isInteger(Math.round(task.estimate * 6000) / 100) ? `${Math.floor(Math.round(task.estimate * 60) / 60)}:${String(Math.round(task.estimate * 60) % 60).padStart(2, '0')}` : est(task.estimate))],
        ['NEEDS', quoted(task.needs)], ['GIVES', quoted(task.gives)], ['WHO', task.assignees.join(', ')], ['CREATED', task.created && `[${day(task.created)}]`], ...task.images.filter(image => !bare(image)).map(image => ['IMAGE', image.url])].filter(([, value]) => value);
      if (properties.length) lines.push(':PROPERTIES:', ...properties.map(([name, value]) => `:${name}: ${value}`), ':END:');
      lines.push(...task.images.filter(bare).map(image => `[[${image.url}]]`), ...noteLines(task).map(note => note.replace(/^• /, '- ').replace(/^\*/, ' *')));
    }
  }
  return tidy(lines);
}
