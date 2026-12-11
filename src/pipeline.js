import { resolveFormat, formatLabel } from './formats/registry.js';
import { loadParser } from './formats/parsers.js';
import { finishModel } from './model/task.js';
import { layoutGraph } from './analyze/graph.js';
import { analyze } from './analyze/index.js';
// Source text → plain-data model for the views. DOM-free: runs in the worker and in Node.
export async function parseDocument(doc) {
  const format = resolveFormat(doc.todo.format, doc.src), parse = await loadParser(format);
  return { format, model: finishModel(parse(doc.src)) };
}
export async function buildModel(doc, { today }) {
  const { format, model } = await parseDocument(doc);
  const { layout, show, weekStart } = doc.todo, on = doc.todo.today ?? today;
  const result = analyze(model, on, weekStart);
  if (layout === 'graph') result.graph = layoutGraph(result.tasks.filter(task => show === 'all' || (show === 'done' ? task.state === 'done' : task.state !== 'done' && task.state !== 'cancelled')));
  return { ...result, format, formatLabel: formatLabel(format), layout, show, weekStart, today: on };
}
