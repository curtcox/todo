import { outline, nameTasks, level, oneLine, tidy } from './shared.js';
import { addDays } from '../model/dates.js';
// Mermaid needs a start and an end for every bar, so missing ones are made up:
// the result is read again, and what differs is reported.
export function toMermaid(model, { today }) {
  const names = nameTasks(model, { all: true, reserved: ['done', 'active', 'crit', 'milestone', 'vert'] }), lines = ['gantt'], plain = text => oneLine(text).replace(/:/g, ' –').replace(/[#;]/g, ' ').replace(/\s+/g, ' ').trim() || 'Untitled';
  const ends = new Map(model.tasks.map(task => [task.id, task.due ?? task.done]));
  if (model.title) lines.push(`    title ${plain(model.title)}`);
  lines.push('    dateFormat YYYY-MM-DD');
  for (const { index, title, rows } of outline(model)) {
    if (index !== null) lines.push(`    section ${plain(title)}`);
    for (const { task } of rows) {
      const finish = task.due ?? task.done, milestone = task.tags.includes('milestone') && task.due, before = task.dependsOn.filter(dep => dep.type === 'FS').map(dep => names.get(dep.id));
      const last = task.dependsOn.filter(dep => dep.type === 'FS').map(dep => ends.get(dep.id)), follows = last.length > 0 && !last.includes(null) && task.start === addDays(last.sort().at(-1), 1);
      const start = milestone ? task.due : (follows ? `after ${before.join(' ')}` : task.start) ?? (before.length && !finish ? `after ${before.join(' ')}` : finish ?? today);
      const end = milestone ? '0d' : finish && finish >= (follows ? task.start : start) ? addDays(finish, 1) : '1d';
      const tags = [{ done: 'done', cancelled: 'done', active: 'active' }[task.status], (level(task.priority) ?? 0) >= 4 && 'crit', milestone && 'milestone'].filter(Boolean);
      lines.push(`    ${plain(task.title)} :${[...tags, names.get(task.id), start, end].join(', ')}`);
    }
  }
  return tidy(lines);
}
