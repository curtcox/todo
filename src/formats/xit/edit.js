import { field } from '../markdown/edit.js';
export function editXit(src, { source }, change) {
  if (change.kind === 'due') return field(src, source, 'due', change.value, '-> ');
  return [{ from: source.box, to: source.box + 1, text: change.value === 'done' ? 'x' : ' ' }];
}
