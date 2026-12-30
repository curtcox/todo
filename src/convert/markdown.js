import { outline, nameTasks, level, interval, short, est, afterList, tagName, oneLine, join, noteLines, safeURL, tidy } from './shared.js';
import { WEEKDAYS } from '../model/dates.js';
const quote = item => /[\s,"]/.test(item) ? `"${item.replaceAll('"', '')}"` : item;
const list = (name, items) => items.length ? `${name}:${items.map(quote).join(',')}` : null;
const picture = ({ url, alt }) => `![${(alt ?? '').replace(/[[\]\n]/g, '')}](${safeURL(url)})`;
const tag = text => { const name = text.split('/').map(part => tagName(part)).filter(Boolean).join('/'); return /^\p{L}/u.test(name) ? `#${name}` : null; };
const FIELD = /^(?:#\p{L}|\^[A-Za-z]|!(?:high|low)$|(?:id|after|due|start|done|created|needs|gives|who|est|every):\S)/u;
// A title's last word must not look like a field.
function title(text, flavor) {
  const words = oneLine(text).split(' '), last = words.at(-1);
  if (FIELD.test(last) || (flavor === 'tasklines' && /^ref:\S/.test(last))) words[words.length - 1] = last.replace(/[:#^!]/, '\\$&');
  return words.join(' ');
}
const ICONS = { 5: '🔺', 4: '⏫', 3: '🔼', 2: '🔽', 1: '⏬' }, WORDS = { d: 'day', w: 'week', m: 'month', y: 'year' };
const spoken = text => { const every = interval(text); return every ? `every ${every.n === 1 ? WORDS[every.unit] : `${every.n} ${WORDS[every.unit]}s`}` : /^[A-Za-z0-9 ,!]+$/.test(text ?? '') ? text : null; };

function fields(flavor, task, names) {
  const key = names.get(task.id), repeat = short(task.recurrence), urgent = level(task.priority);
  const capabilities = [list('needs', task.needs), list('gives', task.gives), list('who', task.assignees), task.estimate !== null && `est:${est(task.estimate)}`];
  const tail = [...task.tags.map(tag), ...task.images.map(picture)];
  if (flavor === 'obsidian') {
    const lagging = task.dependsOn.some(dep => dep.lag), before = afterList(task, names);
    return [...tail, ...capabilities, lagging && list('after', before), key && `🆔 ${key}`, !lagging && before.length > 0 && `⛔ ${before.join(',')}`, urgent && ICONS[urgent], spoken(task.recurrence) && `🔁 ${spoken(task.recurrence)}`,
      task.created && `➕ ${task.created}`, task.start && `🛫 ${task.start}`, task.due && `📅 ${task.due}`, task.done && `✅ ${task.done}`];
  }
  return [key && (flavor === 'tasklines' ? `^${key}` : `id:${key}`), list('after', afterList(task, names)), ...capabilities, task.start && `start:${task.start}`, task.due && `due:${task.due}`, repeat && `every:${repeat}`,
    task.created && `created:${task.created}`, task.done && `done:${task.done}`, flavor === 'tasklines' && list('ref', task.refs), flavor === 'tasklines' && urgent && urgent !== 3 && (urgent > 3 ? '!high' : '!low'), ...tail];
}
const clock = minutes => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
const person = ({ key, title: text, can, free, away, images }) => join([`- @${key}`, text && title(text), list('can', can),
  free?.length && `free:${free.map(({ day, hours, from, to }) => WEEKDAYS[day] + (from === undefined && hours === 8 ? '' : `/${clock(from)}-${clock(to)}`)).join(',')}`,
  away.length && `away:${away.map(({ from, to }) => from === to ? from : `${from}..${to}`).join(',')}`, ...images.map(picture)]);

const BOX = { tasklines: { active: '/', cancelled: '-' }, obsidian: { active: '/', cancelled: '-' }, gfm: { cancelled: 'x' } };
export const toMarkdown = flavor => model => {
  const names = nameTasks(model), lines = [];
  if (model.title) lines.push(`# ${oneLine(model.title)}`, '');
  if (flavor === 'tasklines' && model.people.length) lines.push(...model.people.map(person), '');
  for (const section of outline(model)) {
    if (section.index !== null) lines.push('', `${'#'.repeat(Math.min(6, Math.max(2, section.level)))} ${oneLine(section.title)}`, '');
    for (const { task, depth } of section.rows) {
      const indent = '  '.repeat(depth), box = task.status === 'done' ? 'x' : BOX[flavor][task.status] ?? ' ';
      lines.push(indent + join([`- [${box}]`, title(task.title, flavor), ...fields(flavor, task, names)]));
      for (const note of noteLines(task)) lines.push(`${indent}  ${note.replace(/^[•+*-] /, '- ')}`);
    }
  }
  return tidy(lines);
};
