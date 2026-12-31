import { h, s } from './dom.js';
import { at, hint, legend, taskTable, nothing } from './shared.js';
import { STATES } from '../model/states.js';
// What waits for what, left to right. Positions come from src/analyze/graph.js.
const MARKS = { done: '✓ ', cancelled: '✕ ', active: '… ', blocked: '⛔ ', later: '◷ ', ready: '' }, PAD = 10;
export function renderGraph(view) {
  const { graph } = view;
  if (!view.matching.length) return nothing(view);
  if (graph.tooMany) return h('p', { className: 'td-note' }, `This list has ${graph.tooMany} linked tasks, too many to draw (the limit is ${graph.limit}). Try showing only what is left to do.`);
  if (!graph.nodes.length) return hint(view, 'No tasks depend on each other yet.', 'after');
  const { node } = graph, path = points => points.map(([x, y], index) => {
    if (!index) return `M${x + PAD},${y + PAD}`;
    const [px, py] = points[index - 1], bend = Math.max(20, Math.abs(x - px) / 2);
    return `C${px + PAD + bend},${py + PAD} ${x + PAD - bend},${y + PAD} ${x + PAD},${y + PAD}`;
  }).join('');
  const width = graph.width + PAD * 2, height = graph.height + PAD * 2;
  const nodes = graph.nodes.map(item => { const task = view.byId.get(item.id);
    return h('div', { className: `td-node is-${task.state}${task.overdue ? ' is-overdue' : ''}`, dataset: at(task.source), vars: { '--x': `${item.x + PAD}px`, '--y': `${item.y + PAD}px`, '--w': `${node.width}px`, '--h': `${node.height}px` }, title: `${task.title}: ${STATES[task.state].label}${task.overdue ? ', overdue' : ''}` },
      h('span', { className: 'td-node-title' }, MARKS[task.state], task.title), view.path(task).length ? h('span', { className: 'td-path' }, view.path(task).at(-1)) : null); });
  const notes = [graph.edges.some(edge => edge.kind === 'capability') ? 'Dashed lines: one task gives what the other needs.' : '', graph.edges.some(edge => edge.back) ? 'Red lines close a loop.' : '', graph.alone ? `${graph.alone} unlinked ${graph.alone === 1 ? 'task is' : 'tasks are'} not drawn.` : ''].filter(Boolean).join(' ');
  return h('div', {},
    h('div', { className: 'td-graph', tabindex: '0', dataset: { keep: 'graph' }, role: 'region', 'aria-label': 'Dependency graph; the table below has the same information' },
      h('div', { className: 'td-graph-page', 'aria-hidden': 'true', vars: { '--w': `${width}px`, '--h': `${height}px`, '--print': String(Math.min(1, 680 / width)) } },
        s('svg', { width, height, viewBox: `0 0 ${width} ${height}` }, graph.edges.map(edge => { const [x, y] = edge.points.at(-1);
          return s('g', { class: `td-edge is-${edge.kind}${edge.back ? ' is-back' : ''}` }, s('path', { d: path(edge.points) }), s('path', { class: 'td-head-mark', d: `M${x + PAD},${y + PAD}l-7,-4v8z` })); })),
        nodes)),
    legend(graph.nodes.map(item => view.byId.get(item.id))),
    notes ? h('p', { className: 'td-notes' }, notes) : null,
    taskTable(graph.nodes.map(item => view.byId.get(item.id)), view));
}
