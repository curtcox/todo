import { h } from './dom.js';
import { tick, inline, chips, pictures, waiting, at, sourceButton, nothing, isClosed } from './shared.js';
import { STATES } from '../model/states.js';
// Tasks as cards in a column per state. A task with unfinished parts is left
// out, since its parts stand for it.
const COLUMNS = ['ready', 'active', 'blocked', 'later', 'done'];
export function renderBoard(view) {
  const cards = view.matching.filter(task => !task.children.some(id => !isClosed(view.byId.get(id))));
  if (!cards.length) return nothing(view);
  const column = state => cards.filter(task => task.state === state || (state === 'done' && task.state === 'cancelled'));
  return h('div', { className: 'td-board', dataset: { keep: 'board' } }, COLUMNS.map(state => ({ state, list: column(state) })).filter(({ state, list }) => list.length || state === 'ready' || state === 'active').map(({ state, list }) =>
    h('section', { className: `td-column is-${state}`, 'aria-label': STATES[state].label },
      h('h4', {}, STATES[state].label, h('span', { className: 'td-count' }, ` ${list.length}`)),
      h('ul', { className: 'td-cards' }, list.map(task => h('li', { className: `td-card is-${task.state}${task.overdue ? ' is-overdue' : ''}`, dataset: at(task.source) },
        view.path(task).length ? h('p', { className: 'td-path' }, view.path(task).join(' › ')) : null,
        h('div', { className: 'td-row' }, tick(task), h('div', { className: 'td-main' }, h('span', { className: 'td-title' }, inline(task.title))), sourceButton(task)),
        pictures(task), chips(task, view, { state: task.state === 'cancelled' }), waiting(task, view)))))));
}
