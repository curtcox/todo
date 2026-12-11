import { h } from './dom.js';
import { addDays } from '../model/dates.js';
import { tick, inline, chips, pictures, waiting, at, sourceButton, nothing, isClosed } from './shared.js';
// What to do next, by when it is due.
export function renderAgenda(view) {
  const { today } = view, soon = addDays(today, 7), open = view.matching.filter(task => !isClosed(task)), done = view.matching.filter(task => task.state === 'done');
  const by = key => (a, b) => (a[key] ?? '') < (b[key] ?? '') ? -1 : (a[key] ?? '') > (b[key] ?? '') ? 1 : 0;
  const due = test => open.filter(task => task.due && test(task.due)).sort(by('due'));
  // Undated work that can start now comes before work that cannot.
  const undated = open.filter(task => !task.due && !task.children.length), can = undated.filter(task => task.state === 'ready' || task.state === 'active');
  const groups = [['Overdue', due(date => date < today)], ['Today', due(date => date === today)], ['Next 7 days', due(date => date > today && date <= soon)], ['Later', due(date => date > soon)],
    ['No due date, can start', can], ['No due date, waiting', undated.filter(task => !can.includes(task))], ['Done', done.sort(by('done')).reverse()]].filter(([, list]) => list.length);
  if (!groups.length) return nothing(view);
  return h('div', { className: 'td-agenda' }, groups.map(([name, list]) => [h('h4', { className: 'td-section' }, name, h('span', { className: 'td-count' }, ` ${list.length}`)), h('ul', { className: 'td-list' }, list.map(task =>
    h('li', { className: `td-item is-${task.state}` }, h('div', { className: 'td-row', dataset: at(task.source) }, tick(task), h('div', { className: 'td-main' },
      view.path(task).length ? h('p', { className: 'td-path' }, view.path(task).join(' › ')) : null,
      h('div', { className: 'td-line' }, h('span', { className: 'td-title' }, inline(task.title)), chips(task, view)), waiting(task, view)), pictures(task), sourceButton(task)))))]));
}
