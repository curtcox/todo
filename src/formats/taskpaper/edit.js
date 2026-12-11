import { field } from '../markdown/edit.js';
export function editTaskpaper(src, { source }, change, today) {
  if (change.kind === 'due') return field(src, source, 'due', change.value, '@due(', ')');
  return field(src, source, 'done', change.value === 'done' ? today : null, '@done(', ')');
}
