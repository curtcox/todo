// One person's work across several lists, most useful first: what they can do now,
// by kind, ordered by how much other open work each task holds up. An outside task
// in one list stands for the task it names in another, so a task's reach crosses lists.
import { isFinished } from '../model/task.js';
import { upstreamOf } from './index.js';

export const KINDS = { decide: 'Decide', legal: 'Legal and business', review: 'Review and try out', setup: 'Set up and release', other: 'Other' };
export function kindOf(task) {
  const has = (...needs) => needs.some(need => task.needs.includes(need));
  if (has('legal')) return 'legal';
  if (has('decide') && !has('ops', 'secrets')) return 'decide';
  if (has('review', 'manual-test')) return 'review';
  return has('ops', 'secrets', 'release', 'decide') ? 'setup' : 'other';
}

export function agenda(lists, who) {
  const id = (list, task) => `${list.dir}\0${list.file}\0${task.id}`, held = new Map(), nodes = new Map();
  const holds = (from, to) => held.set(from, (held.get(from) ?? new Set()).add(to));
  for (const list of lists) for (const task of list.model.tasks) if (!isFinished(task)) {
    nodes.set(id(list, task), { list, task });
    for (const blocker of task.blockers) if (blocker.id && blocker.id !== task.id && blocker.kind !== 'parts') holds(id(list, list.model.tasks.find(item => item.id === blocker.id)), id(list, task));
    const upstream = upstreamOf(list, task, lists);
    if (upstream && upstream.list.model.tasks.includes(upstream.task) && !isFinished(upstream.task)) holds(id(upstream.list, upstream.task), id(list, task));
  }
  const reach = start => { const seen = new Set(), queue = [start]; while (queue.length) for (const next of held.get(queue.pop()) ?? []) if (next !== start && !seen.has(next)) { seen.add(next); queue.push(next); } return seen; };
  const items = [];
  for (const [key, { list, task }] of nodes) {
    if (!task.assignees.includes(who) || !['ready', 'active'].includes(task.state)) continue;
    if (task.children.some(child => !isFinished(list.model.tasks.find(item => item.id === child)))) continue;
    const frees = [...reach(key)].map(item => nodes.get(item));
    const parent = list.model.tasks.find(item => item.id === task.parent);
    items.push({ dir: list.dir, file: list.file, line: task.source?.line ?? null, name: task.key, title: task.title, kind: kindOf(task), due: task.due, priority: task.priority, parent: parent?.title ?? null,
      frees: frees.length, dirs: [...new Set(frees.map(item => item.list.dir))].filter(dir => dir !== list.dir) });
  }
  const urgent = item => ['high', 'highest'].includes(item.priority) ? 0 : ['low', 'lowest'].includes(item.priority) ? 2 : 1;
  return items.sort((a, b) => urgent(a) - urgent(b) || b.frees - a.frees || (a.due ?? '9999').localeCompare(b.due ?? '9999') || a.dir.localeCompare(b.dir) || a.line - b.line);
}
