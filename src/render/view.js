import { h } from './dom.js';
import { viewOf } from './shared.js';
import { renderOutline } from './outline.js';
import { renderBoard } from './board.js';
import { renderAgenda } from './agenda.js';
import { renderCalendar } from './calendar.js';
import { renderProgress } from './progress.js';
import { renderGantt } from './gantt.js';
import { renderGraph } from './graph.js';
import { renderCapabilities, renderWorkload } from './people.js';
// Draws a model into the Tasks panel, with any problems listed below it.
export const RENDERERS = { outline: renderOutline, board: renderBoard, agenda: renderAgenda, calendar: renderCalendar, gantt: renderGantt, graph: renderGraph, capabilities: renderCapabilities, workload: renderWorkload, progress: renderProgress };
export function renderView(model, container, ui = {}) {
  const view = viewOf(model), { done, total } = model.progress;
  const summary = total ? h('p', { className: 'td-summary' }, h('progress', { value: done, max: total, 'aria-label': 'Overall progress' }), ` ${done} of ${total} done`) : null;
  const problems = model.diagnostics.length ? h('ul', { className: 'td-diagnostics', 'aria-label': 'Problems' }, model.diagnostics.map(item =>
    h('li', { className: `td-diagnostic is-${item.severity}` }, item.line
      ? h('button', { type: 'button', dataset: { line: String(item.line), endLine: String(item.line), goto: 'true' } }, `Line ${item.line}: ${item.message}`) : item.message))) : null;
  // A redraw keeps the reader's place and the control they were using.
  const held = container.contains(document.activeElement) ? document.activeElement.dataset : {}, label = held.month && document.activeElement.getAttribute('aria-label');
  const before = held.tick || held.due ? [...container.querySelectorAll('.td-tick')].indexOf(document.activeElement.closest('.td-row, .td-card')?.querySelector('.td-tick')) : 0;
  const { scrollTop, scrollLeft } = container, scrolled = ['.td-graph', '.td-gantt-chart', '.td-board'].map(name => [name, container.querySelector(name)?.scrollLeft]);
  container.replaceChildren(...[h('header', { className: 'td-head' }, model.title ? h('h3', { className: 'td-doc-title' }, model.title) : null, summary), RENDERERS[model.layout](view, ui), problems].filter(Boolean));
  Object.assign(container.dataset, { format: model.format, layout: model.layout, show: model.show });
  Object.assign(container, { scrollTop, scrollLeft });
  for (const [name, left] of scrolled) { const node = left && container.querySelector(name); if (node) node.scrollLeft = left; }
  if (held.month) container.querySelector(`.td-calendar-nav [aria-label="${label}"]`)?.focus({ preventScroll: true });
  for (const name of ['tick', 'due']) if (held[name]) container.querySelector(`[data-${name}="${held[name]}"]`)?.focus({ preventScroll: true });
  // A control that has gone, such as a tick in a list of what is left, leaves the focus in the list.
  if ((held.tick || held.due) && !container.contains(document.activeElement)) { const all = [...container.querySelectorAll('.td-tick')]; all[Math.min(before, all.length - 1)]?.focus({ preventScroll: true }); }
}
