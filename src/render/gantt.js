import { h, s } from './dom.js';
import { addDays, toDay, fromDay, weekday } from '../model/dates.js';
import { at, inline, hint, legend, nothing, taskTable } from './shared.js';
import { STATES } from '../model/states.js';
// Bars between the dates the source states, arrows for what waits for what.
// A task missing a date is listed instead of given an invented one.
const ROW = 32, TOP = 26, MAX_WIDTH = 8000;
export function renderGantt(view) {
  const spans = new Map();
  for (const task of view.matching) {
    const end = task.done ?? task.due;
    if (task.start && end && end >= task.start) spans.set(task.id, { task, from: toDay(task.start), to: toDay(end) + 1, bar: true });
    else if (end ?? task.start) spans.set(task.id, { task, from: toDay(end ?? task.start), to: toDay(end ?? task.start) + 1, bar: false });
  }
  const rows = view.matching.filter(task => spans.has(task.id)), without = view.matching.filter(task => !spans.has(task.id) && !task.children.some(id => spans.has(id)));
  if (!view.matching.length) return nothing(view);
  if (!rows.length) return hint(view, 'No tasks have dates yet.', 'due');
  const today = toDay(view.today), list = rows.map(task => spans.get(task.id));
  const first = Math.min(today, ...list.map(span => span.from)) - 2, last = Math.max(today + 1, ...list.map(span => span.to)) + 3, span = last - first;
  const scale = Math.min(MAX_WIDTH / span, Math.max(560 / span, Math.min(26, span < 120 ? 10 : 4))), width = Math.ceil(span * scale), height = TOP + rows.length * ROW;
  const x = day => Math.round((day - first) * scale * 10) / 10, mid = index => TOP + index * ROW + ROW / 2, row = new Map(rows.map((task, index) => [task.id, index]));
  const format = options => date => new Intl.DateTimeFormat(undefined, { timeZone: 'UTC', ...options }).format(new Date(`${date}T00:00:00Z`));
  const ticks = [], months = span > 70, name = format(months ? { month: 'short', year: '2-digit' } : { month: 'short', day: 'numeric' });
  if (months) { for (let date = fromDay(first).slice(0, 7) + '-01', every = Math.max(1, Math.ceil(70 / (30 * scale))), n = 0; toDay(date) <= last; date = addDays(date, 32).slice(0, 7) + '-01', n++) if (toDay(date) >= first && n % every === 0) ticks.push(date); }
  else for (let day = first; day <= last; day++) if (weekday(fromDay(day)) === 0) ticks.push(fromDay(day));
  const shape = ({ task, from, to, bar }, index) => {
    const y = mid(index), state = `td-bar is-${task.state}${task.overdue ? ' is-overdue' : ''}`;
    const title = s('title', {}, `${task.title}: ${STATES[task.state].label}${task.overdue ? ', overdue' : ''}${task.start ? `, starts ${task.start}` : ''}${task.due ? `, due ${task.due}` : ''}${task.done ? `, done ${task.done}` : ''}`);
    return s('g', { class: 'td-mark' }, title, bar ? s('rect', { class: state, x: x(from), y: y - 8, width: Math.max(6, x(to) - x(from)), height: 16, rx: 4 }) : s('path', { class: state, d: `M${x(from + .5)},${y - 8}l8,8l-8,8l-8,-8z` }));
  };
  const edge = (from, to, kind) => {
    const a = spans.get(from), b = spans.get(to), y1 = mid(row.get(from)), y2 = mid(row.get(to)), x1 = a.bar ? x(a.to) : x(a.from + .5) + 8, x2 = b.bar ? x(b.from) : x(b.from + .5) - 8, turn = x1 + 8, half = y1 + (y2 > y1 ? ROW / 2 : -ROW / 2);
    const d = x2 >= turn + 8 ? `M${x1},${y1}H${turn}V${y2}H${x2 - 5}` : `M${x1},${y1}H${turn}V${half}H${x2 - 12}V${y2}H${x2 - 5}`;
    return s('g', { class: `td-edge is-${kind}` }, s('path', { d }), s('path', { class: 'td-head-mark', d: `M${x2},${y2}l-6,-4v8z` }));
  };
  const edges = rows.flatMap(task => task.dependsOn.filter(dep => dep.type === 'FS' && spans.has(dep.id) && row.has(dep.id) && dep.id !== task.id).map(dep => edge(dep.id, task.id, 'task')));
  return h('div', {},
    h('div', { className: 'td-gantt', vars: { '--print': String(Math.min(1, 680 / (width + 180))) } },
      h('ul', { className: 'td-gantt-names' }, rows.map(task => h('li', { className: `is-${task.state}`, dataset: at(task.source), title: task.title }, ' '.repeat(Math.min(4, view.path(task).length)), task.state === 'done' ? '✓ ' : '', task.title))),
      h('div', { className: 'td-gantt-chart', tabindex: '0', dataset: { keep: 'gantt' }, role: 'region', 'aria-label': 'Chart; the table below has the same information' },
        s('svg', { width, height, viewBox: `0 0 ${width} ${height}`, 'aria-hidden': 'true' },
          ticks.map(date => [s('line', { class: 'td-grid', x1: x(toDay(date)), x2: x(toDay(date)), y1: 18, y2: height }), s('text', { class: 'td-axis', x: x(toDay(date)) + 3, y: 13 }, name(date))]),
          s('line', { class: 'td-today', x1: x(today + .5), x2: x(today + .5), y1: 18, y2: height }),
          edges, list.map(shape)))),
    legend(rows),
    h('p', { className: 'td-notes' }, 'Bars run from a start date to a due or completion date; diamonds have one date only. The dashed line is today.'),
    without.length ? h('details', {}, h('summary', {}, `${without.length} without dates`), h('ul', {}, without.map(task => h('li', { dataset: at(task.source) }, inline(task.title))))) : null,
    taskTable(rows, view));
}
