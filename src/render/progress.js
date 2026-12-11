import { h, s } from './dom.js';
import { addDays, toDay, fromDay } from '../model/dates.js';
import { isClosed } from './shared.js';
// What has been finished, and when. Counts are of tasks with no parts.
export function renderProgress(view) {
  const leaves = view.tasks.filter(task => !task.children.length && task.state !== 'cancelled'), done = leaves.filter(task => task.state === 'done');
  const weekAgo = addDays(view.today, -7), open = leaves.filter(task => !isClosed(task));
  const tile = (value, name) => h('div', { className: 'td-tile' }, h('strong', {}, String(value)), h('span', {}, name));
  const dated = done.filter(task => task.done).sort((a, b) => a.done < b.done ? -1 : 1), undated = done.length - dated.length;
  return h('div', { className: 'td-stats' },
    h('div', { className: 'td-tiles' }, tile(`${leaves.length ? Math.round(done.length / leaves.length * 100) : 0}%`, `${done.length} of ${leaves.length} done`), tile(dated.filter(task => task.done > weekAgo && task.done <= view.today).length, 'done in the last 7 days'), tile(open.filter(task => task.state === 'ready' || task.state === 'active').length, 'can be worked on'), tile(open.filter(task => task.state === 'blocked').length, 'blocked'), tile(open.filter(task => task.overdue).length, 'overdue')),
    dated.length ? chart(dated, view) : h('p', { className: 'td-empty' }, 'No completion dates yet, so there is no history to draw.'),
    undated ? h('p', { className: 'td-notes' }, `${undated} finished ${undated === 1 ? 'task has' : 'tasks have'} no completion date, so ${undated === 1 ? 'it is' : 'they are'} not in the chart.`) : null);
}
function chart(dated, view) {
  const totals = new Map();
  dated.forEach((task, index) => totals.set(task.done, { count: index + 1, titles: [...totals.get(task.done)?.titles ?? [], task.title] }));
  const points = [...totals].map(([date, value]) => ({ date, ...value }));
  const width = 640, height = 220, box = { left: 34, right: 40, top: 14, bottom: 28 };
  const from = toDay(points[0].date) - 1, to = Math.max(toDay(points.at(-1).date), toDay(view.today)), max = dated.length;
  const x = day => box.left + (day - from) / Math.max(1, to - from) * (width - box.left - box.right), y = count => height - box.bottom - count / max * (height - box.top - box.bottom);
  let path = `M${x(from)},${y(0)}`;
  for (const point of points) path += `H${x(toDay(point.date))}V${y(point.count)}`;
  path += `H${x(to)}`;
  const step = Math.max(1, Math.ceil(max / 4)), rows = []; for (let count = 0; count <= max; count += step) rows.push(count);
  const name = date => new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));
  return h('figure', { className: 'td-figure' }, h('figcaption', {}, 'Tasks finished, running total'),
    s('svg', { viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-label': `${max} tasks finished between ${points[0].date} and ${points.at(-1).date}` },
      rows.map(count => [s('line', { class: 'td-grid', x1: box.left, x2: width - box.right, y1: y(count), y2: y(count) }), s('text', { class: 'td-axis', x: box.left - 6, y: y(count) + 4, 'text-anchor': 'end' }, String(count))]),
      s('text', { class: 'td-axis', x: box.left, y: height - 8 }, name(fromDay(from + 1))), s('text', { class: 'td-axis', x: width - box.right, y: height - 8, 'text-anchor': 'end' }, name(fromDay(to))),
      s('path', { class: 'td-curve', d: path }),
      points.map(point => s('g', { class: 'td-point' }, s('title', {}, `${name(point.date)}: ${point.count} in all. ${point.titles.join(', ')}`), s('circle', { class: 'td-hit', cx: x(toDay(point.date)), cy: y(point.count), r: 14 }), s('circle', { class: 'td-dot', cx: x(toDay(point.date)), cy: y(point.count), r: 4.5 }))),
      s('text', { class: 'td-axis is-strong', x: x(to) + 6, y: y(max) + 4 }, String(max))),
    h('details', {}, h('summary', {}, 'As a table'), h('table', { className: 'td-table' }, h('thead', {}, h('tr', {}, ['Date', 'Finished', 'Total'].map(text => h('th', { scope: 'col' }, text)))), h('tbody', {}, points.map(point => h('tr', {}, h('td', {}, point.date), h('td', {}, point.titles.join(', ')), h('td', {}, String(point.count))))))));
}
