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
  // A redraw keeps the reader's place and the control they were using. Each view
  // names what it wants kept with `data-keep`; this does not know the views.
  const keepers = () => [...container.querySelectorAll('[data-keep]')], ticks = () => [...container.querySelectorAll('.td-tick')];
  const active = container.contains(document.activeElement) ? document.activeElement : null, held = active?.dataset.keep;
  const row = ticks().indexOf(active?.closest('.td-row, .td-card')?.querySelector('.td-tick'));
  const { scrollTop, scrollLeft } = container, scrolled = new Map(keepers().filter(node => node.scrollLeft).map(node => [node.dataset.keep, node.scrollLeft]));
  container.replaceChildren(...[h('header', { className: 'td-head' }, model.title ? h('h3', { className: 'td-doc-title' }, model.title) : null, summary), RENDERERS[model.layout](view, ui), problems].filter(Boolean));
  Object.assign(container.dataset, { format: model.format, layout: model.layout, show: model.show });
  Object.assign(container, { scrollTop, scrollLeft });
  for (const node of keepers()) {
    if (scrolled.has(node.dataset.keep)) node.scrollLeft = scrolled.get(node.dataset.keep);
    if (held && node.dataset.keep === held) node.focus({ preventScroll: true });
  }
  // A control that has gone, such as a tick in a list of what is left, leaves the focus in the list.
  if (held && row >= 0 && !container.contains(document.activeElement)) ticks()[Math.min(row, ticks().length - 1)]?.focus({ preventScroll: true });
}
