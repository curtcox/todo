import { NAME } from '../formats/fields.js';
// Helpers for writing a task model as text.
export function outline(model) {
  const children = new Map();
  for (const task of model.tasks) (children.get(task.parent) ?? children.set(task.parent, []).get(task.parent)).push(task);
  const below = (task, depth) => [{ task, depth }, ...(children.get(task.id) ?? []).flatMap(child => below(child, depth + 1))];
  const roots = children.get(null) ?? [];
  return [null, ...model.sections.keys()].map(index => ({ index, title: index === null ? null : model.sections[index].title, level: index === null ? 0 : model.sections[index].level ?? 2,
    rows: roots.filter(task => (task.section ?? null) === index).flatMap(task => below(task, 0)) })).filter(({ index, rows }) => index !== null || rows.length);
}
// Names for tasks that others refer to; with `all`, for every task.
export function nameTasks(model, { valid = new RegExp(`^${NAME}$`), reserved = [], all = false, parents = false } = {}) {
  const names = new Map(), used = new Set(reserved), wanted = new Set(model.tasks.flatMap(task => [...task.dependsOn.map(dep => dep.id), ...(parents && task.parent ? [task.parent] : [])]));
  for (const task of model.tasks) if (task.key !== null && valid.test(task.key) && !used.has(task.key)) { names.set(task.id, task.key); used.add(task.key); }
  for (const task of model.tasks) if (!names.has(task.id) && (all || wanted.has(task.id))) {
    const words = `${task.key ?? ''} ${task.title}`.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().match(/[a-z0-9]+/g) ?? [];
    let base = words.slice(0, 2).join('-').slice(0, 24).replace(/-$/, ''), name;
    if (!/^[a-z]/.test(base)) base = `t${base}`;
    for (let n = 1; used.has(name = n === 1 ? base : `${base}-${n}`); n++);
    names.set(task.id, name); used.add(name);
  }
  return names;
}
// Priorities on one scale, 5 (highest) to 1.
export function level(priority) {
  if (priority === null) return null;
  const words = { highest: 5, high: 4, medium: 3, low: 2, lowest: 1 };
  if (words[priority]) return words[priority];
  if (/^!+$/.test(priority)) return Math.min(5, priority.length + 2);
  if (/^[A-Z]$/.test(priority)) return { A: 4, B: 3 }[priority] ?? 2;
  if (/^\d+$/.test(priority)) return { 1: 4, 2: 3 }[priority] ?? 2;
  return 3;
}
export const letter = priority => ({ 5: 'A', 4: 'A', 3: 'B', 2: 'C', 1: 'C' })[level(priority)];
// Repeats on one form: { n, unit }, or null if it is more than a plain interval.
export function interval(text) {
  if (!text) return null;
  const unit = { d: 'd', w: 'w', m: 'm', y: 'y', D: 'd', W: 'w', M: 'm', Y: 'y' };
  let match = /^(?:\+|\+\+|\.\+)?(\d{0,3})([dwmy])$/.exec(text) ?? /^every (?:(\d{1,3}) )?(d|w|m|y)(?:ay|eek|onth|ear)s?$/.exec(text);
  if (match) return { n: Number(match[1] || 1), unit: unit[match[2]] };
  match = /^FREQ=(D|W|M|Y)(?:AI|EEK|ONTH|EAR)LY(?:;INTERVAL=(\d{1,3}))?$/.exec(text);
  return match ? { n: Number(match[2] || 1), unit: unit[match[1]] } : null;
}
export const short = text => { const every = interval(text); return every && `${every.n === 1 ? '' : every.n}${every.unit}`; };
export const est = hours => { const round = value => Number(value.toFixed(4)); return hours < 1 && Number.isInteger(round(hours * 60)) ? `${round(hours * 60)}m` : `${round(hours)}h`; };
export const afterList = (task, names, plain = false) => task.dependsOn.filter(dep => dep.type === 'FS').map(({ id, lag }) => names.get(id) + (lag && !plain ? `${lag > 0 ? '+' : ''}${lag}d` : ''));
export const tagName = (tag, other = '-') => tag.replace(/^[+@#]+/, '').replace(/[^\p{L}\p{N}_-]+/gu, other).replace(/^-+|-+$/g, '');
export const oneLine = text => text.replace(/\s+/g, ' ').trim();
export const join = words => words.filter(word => word !== null && word !== 0 && word !== undefined && word !== '' && word !== false).join(' ');
export const noteLines = task => task.notes.split('\n').map(line => line.trim()).filter(Boolean);
export const safeURL = url => url.replaceAll('(', '%28').replaceAll(')', '%29');
export const tidy = lines => `${lines.join('\n').replace(/\n{3,}/g, '\n\n').trim()}\n`;
