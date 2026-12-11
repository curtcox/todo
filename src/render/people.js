import { h } from './dom.js';
import { at, hint, hoursLabel, inline, isClosed, pictures } from './shared.js';
const list = items => items.length ? items.map((item, index) => [index ? ', ' : '', item]) : '–';
const table = (heads, rows) => h('div', { className: 'td-scroll', tabindex: '0', role: 'region', 'aria-label': 'Table' }, h('table', { className: 'td-table' }, h('thead', {}, h('tr', {}, heads.map(text => h('th', { scope: 'col' }, text)))), h('tbody', {}, rows)));

// Every capability: who has it, what would give it, and what needs it.
export function renderCapabilities(view) {
  const names = [...new Set([...view.people.flatMap(person => person.can), ...view.tasks.flatMap(task => [...task.gives, ...task.needs])])].sort();
  if (!names.length) return hint(view, 'No capabilities yet.', 'needs');
  const rows = names.map(name => {
    const people = view.people.filter(person => person.can.includes(name)), givers = view.tasks.filter(task => task.gives.includes(name) && task.state !== 'cancelled');
    const needers = view.tasks.filter(task => task.needs.includes(name)), open = needers.filter(task => !isClosed(task)), now = people.length || givers.some(task => task.state === 'done');
    const state = now ? ['yes', '✓ Available'] : givers.length ? ['later', '◷ Not yet'] : ['no', '✕ Nobody'];
    const tasks = items => list(items.map(task => h('span', { className: `td-mini is-${task.state}`, dataset: at(task.source) }, isClosed(task) ? '✓ ' : '', task.title)));
    return { open: open.length, row: h('tr', {}, h('th', { scope: 'row' }, name), h('td', {}, h('span', { className: `td-have is-${state[0]}` }, state[1])), h('td', {}, list(people.map(person => `@${person.key}`))), h('td', {}, tasks(givers)), h('td', {}, tasks(needers))) };
  });
  return h('div', {}, table(['Capability', 'Now', 'Who can', 'Unlocked by', 'Needed by'], rows.map(item => item.row)),
    view.people.length ? h('ul', { className: 'td-cards td-people-cards' }, view.people.map(person => h('li', { className: 'td-card', dataset: at(person.source) }, pictures(person), h('strong', {}, `@${person.key} `), inline(person.title),
      h('p', { className: 'td-notes' }, person.can.length ? `Can: ${person.can.join(', ')}` : 'No capabilities listed')))) : null);
}

// Each person's free hours against work due, week by week.
export function renderWorkload(view) {
  if (!view.people.length) return h('p', { className: 'td-empty' }, view.format === 'tasklines' ? 'No people yet. Add a line such as “- @ana free:Mon-Fri/17:00-20:00”, and give tasks who:ana est:3h.' : 'This format cannot say who is free. Tasklines can.');
  const week = date => new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));
  // Over means more work due by a week's end than hours free until then.
  const cell = ({ free, work }, index, weeks) => {
    const total = key => weeks.slice(0, index + 1).reduce((sum, item) => sum + (item[key] ?? 0), 0);
    const over = free !== null && work > 0 && total('work') > total('free') + 1e-9, meter = free ? h('progress', { max: String(free), value: String(Math.min(work, free)), 'aria-hidden': 'true' }) : null;
    return h('td', { className: `td-load${over ? ' is-over' : ''}${free === 0 ? ' is-none' : ''}` }, h('span', {}, over ? '⚠ ' : '', work ? hoursLabel(work) : free === 0 ? 'away' : '–', free ? h('span', { className: 'td-soft' }, ` of ${hoursLabel(free)}`) : work && free === 0 ? h('span', { className: 'td-soft' }, ' of 0') : null), meter);
  };
  const other = view.workload.some(item => item.later || item.undated);
  return h('div', {}, table(['Who', ...view.workload[0].weeks.map(item => week(item.from)), ...(other ? ['Later or undated'] : [])], view.workload.map(item => h('tr', {}, h('th', { scope: 'row' }, `@${item.person}`, item.known ? null : h('span', { className: 'td-soft' }, ' hours unknown')), item.weeks.map(cell), other ? h('td', {}, item.later + item.undated ? hoursLabel(item.later + item.undated) : '–') : null))),
    h('p', { className: 'td-notes' }, `Each column is a week. Work is counted in the week it is due, and overdue work in the first. ⚠ marks more work due by then than there are free hours for. Work assigned to several people is split evenly.${view.unassigned ? ` ${view.unassigned} unfinished ${view.unassigned === 1 ? 'task has' : 'tasks have'} nobody assigned.` : ''}`));
}
