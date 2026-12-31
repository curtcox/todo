import { h } from './dom.js';
import { tick, inline, chips, pictures, waiting, progress, at, sourceButton, nothing } from './shared.js';
import { STATES } from '../model/states.js';
// The whole–part tree, under its section headings. When filtered, the tasks a
// match is part of are shown too.
export function renderOutline(view) {
  const shown = new Set();
  for (const task of view.matching) for (let item = task; item && !shown.has(item.id); item = view.byId.get(item.parent)) shown.add(item.id);
  const row = task => {
    const children = task.children.map(id => view.byId.get(id)).filter(child => shown.has(child.id));
    return h('li', { className: `td-item is-${task.state}${task.overdue ? ' is-overdue' : ''}` },
      h('div', { className: 'td-row', dataset: at(task.source) },
        tick(task),
        h('div', { className: 'td-main' },
          h('div', { className: 'td-line' }, h('span', { className: 'td-title' }, inline(task.title) ), h('span', { className: 'td-sr' }, ` (${STATES[task.state].label})`), progress(task), chips(task, view)),
          waiting(task, view), task.notes ? h('p', { className: 'td-notes' }, inline(task.notes)) : null),
        pictures(task), sourceButton(task)),
      children.length ? h('ul', { className: 'td-list' }, children.map(row)) : null);
  };
  const out = [], roots = view.tasks.filter(task => !view.byId.has(task.parent) && shown.has(task.id));
  for (const section of [null, ...view.sections.keys()]) {
    const list = roots.filter(task => task.section === section);
    if (!list.length) continue;
    if (section !== null) out.push(h('h4', { className: 'td-section' }, view.sections[section].title));
    out.push(h('ul', { className: 'td-list' }, list.map(row)));
  }
  if (!out.length) out.push(nothing(view));
  if (view.people.length && view.show !== 'done') out.push(h('h4', { className: 'td-section' }, 'People and resources'), h('ul', { className: 'td-list td-people' }, view.people.map(person =>
    h('li', { className: 'td-item' }, h('div', { className: 'td-row', dataset: at(person.source) }, h('div', { className: 'td-main' }, h('div', { className: 'td-line' }, h('span', { className: 'td-title' }, `@${person.key} `, inline(person.title)),
      h('span', { className: 'td-chips' }, person.can.map(name => h('span', { className: 'td-chip is-gives' }, `can ${name}`))))), pictures(person))))));
  return h('div', { className: 'td-outline' }, out);
}
