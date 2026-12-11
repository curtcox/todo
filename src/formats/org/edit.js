import { WEEKDAYS, weekday } from '../../model/dates.js';
// Edits to Org text: a headline's keyword and planning line, or a checkbox.
export function editOrg(src, task, change, today) {
  const { source } = task;
  if (source.box !== undefined) {
    if (change.kind === 'due') throw new Error('Org checkboxes cannot have due dates. Make it a TODO headline instead.');
    return [{ from: source.box, to: source.box + 1, text: change.value === 'done' ? 'X' : ' ' }];
  }
  if (change.kind === 'due') return plan(src, source, 'due', change.value, 'DEADLINE: <', '>');
  const word = source.sequence[change.value];
  if (!word) throw new Error(`This file’s #+TODO line has no keyword for ${change.value === 'done' ? 'done' : 'not done'}. Edit the source instead.`);
  return [{ ...source.keyword, text: word }, ...plan(src, source, 'done', change.value === 'done' ? today : null, 'CLOSED: [', ']')];
}
// Sets or clears one date on the planning line, making or removing the line.
function plan(src, { planning, fields, stamps, lineEnd, eol, indent }, key, date, before, after) {
  const span = fields[key], stamp = date && `${date} ${WEEKDAYS[weekday(date)]}`;
  if (date && span) return [{ ...stamps[key], text: stamp }];
  if (date) return planning ? [{ from: planning.from, to: planning.from, text: `${before}${stamp}${after} ` }] : [{ from: lineEnd, to: lineEnd, text: `${eol}${indent}${before}${stamp}${after}` }];
  if (!span) return [];
  if (span.from === planning.from && span.to === planning.to) return [{ from: lineEnd, to: planning.lineEnd, text: '' }];
  let { from, to } = span;
  if (from === planning.from) while (/[ \t]/.test(src[to])) to++; else while (/[ \t]/.test(src[from - 1])) from--;
  return [{ from, to, text: '' }];
}
