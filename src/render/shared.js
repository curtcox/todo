import { h, image } from './dom.js';
import { toDay } from '../model/dates.js';
// Pieces every view shares. `view` wraps a model with lookups.
export const STATES = Object.freeze({ ready: 'Ready', active: 'In progress', blocked: 'Blocked', later: 'Not yet', done: 'Done', cancelled: 'Cancelled' });
export const isClosed = task => task.state === 'done' || task.state === 'cancelled';

export function viewOf(model) {
  const byId = new Map(model.tasks.map(task => [task.id, task]));
  const wanted = task => model.show === 'all' || (model.show === 'done' ? task.state === 'done' : !isClosed(task));
  return { ...model, byId, wanted, matching: model.tasks.filter(wanted),
    path: task => { const names = []; for (let at = byId.get(task.parent); at; at = byId.get(at.parent)) names.unshift(at.title); return names; } };
}
// A title's links, code and bold text; everything else is plain text.
export function inline(text) {
  const parts = [];
  let at = 0;
  for (const match of text.matchAll(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)|(https?:\/\/[^\s<>]*[^\s<>.,;:!?)])|`([^`]+)`|\*\*([^*]+)\*\*/g)) {
    parts.push(text.slice(at, match.index));
    const [whole, label, url, bare, code, bold] = match;
    parts.push(url || bare ? h('a', { href: url ?? bare }, label ?? bare) : code ? h('code', {}, code) : h('strong', {}, bold));
    at = match.index + whole.length;
  }
  return [...parts, text.slice(at)].filter(part => part !== '');
}
export function dayLabel(date, today) {
  const away = toDay(date) - toDay(today);
  if (away === 0) return 'today';
  if (away === 1) return 'tomorrow';
  if (away === -1) return 'yesterday';
  const options = { month: 'short', day: 'numeric', timeZone: 'UTC', ...(away > -7 && away < 7 ? { weekday: 'short' } : {}), ...(date.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }) };
  return new Intl.DateTimeFormat(undefined, options).format(new Date(`${date}T00:00:00Z`));
}
export const hoursLabel = hours => hours < 1 ? `${Math.round(hours * 60)} min` : `${Math.round(hours * 10) / 10} h`;
const time = (date, today) => h('time', { datetime: date, title: date }, dayLabel(date, today));

export const pictures = item => item.images.length ? h('span', { className: 'td-pictures' }, item.images.map(picture =>
  h('a', { href: picture.url, 'aria-label': `Open picture${picture.alt ? `: ${picture.alt}` : ''}` }, image(picture, 'td-picture')))) : null;

// The tick box. Cancelled tasks have none to tick.
export function tick(task) {
  const box = h('input', { type: 'checkbox', className: 'td-tick', 'aria-label': `Done: ${task.title}`, dataset: { tick: task.id } });
  box.checked = task.status === 'done'; box.indeterminate = task.status === 'active'; box.disabled = task.state === 'cancelled';
  return box;
}
export function blockerText(blocker, view) {
  const other = blocker.id && view.byId.get(blocker.id), name = other && `“${other.title}”`;
  switch (blocker.kind) {
    case 'task': return blocker.until ? `${dayLabel(blocker.until, view.today)} (after ${name})` : name;
    case 'capability': return `${name}, which gives ${blocker.capability}`;
    case 'question': return 'an answer (it is marked as in question)';
    case 'parts': return `its part ${name}`;
    default: return `someone or something that gives ${blocker.capability}`;
  }
}
// Opens the due date picker.
const dueButton = (task, view) => h('button', { type: 'button', className: `td-chip td-due${task.due ? '' : ' is-unset'}`, dataset: { due: task.id }, 'aria-label': task.due ? `due ${dayLabel(task.due, view.today)}, change due date of ${task.title}` : `+ due: Set due date of ${task.title}` }, task.due ? ['due ', time(task.due, view.today)] : '+ due');
const chip = (kind, ...content) => h('span', { className: `td-chip is-${kind}` }, content);
export function chips(task, view, { state = true } = {}) {
  const closed = isClosed(task), list = [];
  if (state && task.state !== 'ready' && task.state !== 'done') list.push(chip(task.state, STATES[task.state]));
  if (task.overdue) list.push(chip('overdue', 'Overdue'));
  if (task.due || (!closed && !task.source?.dateless)) list.push(dueButton(task, view));
  if (task.done) list.push(chip('date', 'done ', time(task.done, view.today)));
  if (!closed && task.start && task.start > view.today) list.push(chip('date', 'starts ', time(task.start, view.today)));
  if (task.priority) list.push(chip('priority', `${task.priority} priority`));
  if (task.recurrence) list.push(chip('date', `repeats: ${task.recurrence}`));
  if (task.estimate !== null && !closed) list.push(chip('date', hoursLabel(task.estimate)));
  for (const name of task.assignees) list.push(chip('who', `@${name}`));
  for (const name of task.needs) if (!closed) list.push(chip('needs', `needs ${name}`));
  for (const name of task.gives) list.push(chip('gives', `gives ${name}`));
  for (const name of task.tags) list.push(chip('tag', /^[+@]/.test(name) ? name : `#${name}`));
  for (const ref of task.refs) list.push(chip('ref', /^https?:\/\//i.test(ref) ? h('a', { href: ref }, ref) : h('code', { title: 'Commit reference' }, ref)));
  return list.length ? h('span', { className: 'td-chips' }, list) : null;
}
export const waiting = (task, view) => task.blockers.length ? h('p', { className: 'td-waiting' }, 'Waiting for ', task.blockers.map(item => blockerText(item, view)).join('; ')) : null;
export const progress = task => task.progress?.total ? h('span', { className: 'td-progress' },
  h('progress', { value: task.progress.done, max: task.progress.total, 'aria-label': `Progress of ${task.title}` }), ` ${task.progress.done}/${task.progress.total}`) : null;
// Marks an element as belonging to source lines; clicking it goes there.
export const at = source => source ? { line: String(source.line), endLine: String(source.endLine ?? source.line) } : {};
export const sourceButton = task => task.source ? h('button', { type: 'button', className: 'td-goto', title: 'Show in source', 'aria-label': `Show “${task.title}” in source`, dataset: { ...at(task.source), goto: 'true' } }, '↦') : null;
export const empty = text => h('p', { className: 'td-empty' }, text);
const FIRST = { todotxt: 'My first task', org: '* TODO My first task', taskpaper: '- My first task', xit: '[ ] My first task', mermaid: 'My first task :2027-03-01, 3d', ical: 'BEGIN:VTODO' };
export const nothing = view => view.tasks.length ? empty(view.show === 'done' ? 'Nothing is done yet.' : 'Nothing left to do.') : empty(`No tasks yet. Type “${FIRST[view.format] ?? '- [ ] My first task'}” in the source.`);
// What to type to fill an empty view, in the list's own syntax.
const SYNTAX = { due: { org: 'DEADLINE: <2027-03-01 Mon> under a headline', taskpaper: '@due(2027-03-01)', xit: '-> 2027-03-01', ical: 'DUE;VALUE=DATE:20270301', mermaid: 'dates after a colon, as in Task :2027-03-01, 3d', obsidian: '📅 2027-03-01', default: 'due:2027-03-01' }, after: { org: ':ID: a to one task’s properties and :BLOCKER: ids(a) to another’s', taskpaper: '@id(a) on one task and @after(a) on another', xit: '#id=a on one task and #after=a on another', ical: 'RELATED-TO;RELTYPE=DEPENDS-ON: and another task’s UID', mermaid: 'a name to one task and “after name” to another', tasklines: '^a on one task and after:a on another', obsidian: '🆔 a on one task and ⛔ a on another', default: 'id:a on one task and after:a on another' }, needs: { org: ':NEEDS: welding to a task’s properties', taskpaper: '@needs(welding) to a task', xit: '#needs=welding to a task', ical: 'X-TODO-NEEDS:welding to a task', mermaid: 'them in another format: Mermaid has none', default: 'needs:welding to a task' } };
export const hint = (view, text, field) => empty(`${text} Add ${SYNTAX[field][view.format] ?? SYNTAX[field].default}.`);
// The text equivalent of a drawing.
export function taskTable(tasks, view) {
  const links = task => [...task.dependsOn.map(dep => view.byId.get(dep.id).title), ...task.blockers.filter(item => item.kind === 'capability').map(item => view.byId.get(item.id).title)];
  return h('details', { className: 'td-as-table' }, h('summary', {}, 'As a table'), h('div', { className: 'td-scroll', tabindex: '0', role: 'region', 'aria-label': 'Table' }, h('table', { className: 'td-table' },
    h('thead', {}, h('tr', {}, ['Task', 'State', 'Start', 'Due', 'Done', 'Waits for'].map(text => h('th', { scope: 'col' }, text)))),
    h('tbody', {}, tasks.map(task => h('tr', { dataset: at(task.source) }, h('th', { scope: 'row' }, task.title, ' ', sourceButton(task)), h('td', {}, STATES[task.state], task.overdue ? ', overdue' : ''), [task.start, task.due, task.done].map(date => h('td', {}, date ?? '–')), h('td', {}, links(task).join(', ') || '–')))))));
}
// What a drawing's colors mean, for the states it shows.
const COLORS = [['ready', 'Ready'], ['active', 'In progress'], ['blocked', 'Blocked or not yet'], ['done', 'Done or cancelled']], GROUP = { later: 'blocked', cancelled: 'done' };
export function legend(tasks) {
  const shown = new Set(tasks.map(task => GROUP[task.state] ?? task.state)), item = (kind, text) => h('span', {}, h('span', { className: `td-swatch is-${kind}` }), text);
  return h('p', { className: 'td-legend' }, COLORS.filter(([kind]) => shown.has(kind)).map(([kind, text]) => item(kind, text)), tasks.some(task => task.overdue) ? item('overdue', 'Overdue (red outline)') : null);
}
