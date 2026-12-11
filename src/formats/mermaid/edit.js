import { addDays } from '../../model/dates.js';
export function editMermaid(src, task, change) {
  const { source } = task;
  if (change.kind === 'status') {
    if (change.value === 'done') return [source.tag ? { from: source.tag.from, to: source.tag.to, text: 'done' } : { from: source.data, to: source.data, text: /[ \t]/.test(src[source.data] ?? '') ? ' done,' : 'done, ' }];
    const tag = source.done;
    let { to } = tag;
    while (/[ \t,]/.test(src[to] ?? '')) to++;
    return [{ from: tag.from, to, text: '' }];
  }
  if (change.value === null) throw new Error('Every task in a Mermaid chart needs an end. Edit the source instead.');
  if (!source.endSpan || !source.editable || task.tags.includes('milestone')) throw new Error('This end date cannot be changed here. Edit the source instead.');
  return [{ from: source.endSpan.from, to: source.endSpan.to, text: source.inclusive ? change.value : addDays(change.value, 1) }];
}
