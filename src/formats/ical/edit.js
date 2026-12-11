// Edits to a VTODO: whole property lines are set, added before END, or removed.
export function editIcal(src, task, change, today) {
  const { lines, endAt } = task.source, plain = date => date.replaceAll('-', ''), eol = src[endAt - 2] === '\r' ? '\r\n' : '\n';
  const set = (name, text) => lines[name] ? { from: lines[name].from, to: lines[name].to, text } : { from: endAt, to: endAt, text: text + eol };
  const drop = name => lines[name] ? [{ from: lines[name].from, to: lines[name].next, text: '' }] : [];
  if (change.kind === 'status') return change.value === 'done'
    ? [set('STATUS', 'STATUS:COMPLETED'), set('COMPLETED', `COMPLETED:${plain(today)}T120000Z`), ...(lines['PERCENT-COMPLETE'] ? [set('PERCENT-COMPLETE', 'PERCENT-COMPLETE:100')] : [])].reduce(joinInserts, [])
    : [set('STATUS', 'STATUS:NEEDS-ACTION'), ...drop('COMPLETED'), ...drop('PERCENT-COMPLETE')];
  if (change.value === null) return [...drop('DUE'), ...drop('DURATION')];
  // Keep a time of day, and the kind of date the start uses, as the standard asks.
  const model = lines.DUE ?? lines.DTSTART, value = model?.value ?? '', head = model ? model.head.replace(/^[^;]+/, 'DUE') : 'DUE;VALUE=DATE';
  const text = `${head}:${plain(change.value)}${value.slice(8)}`;
  return [set('DUE', text), ...drop('DURATION')];
}
function joinInserts(list, edit) {
  const same = list.find(item => item.from === edit.from && item.to === edit.to && edit.from === edit.to);
  if (same) same.text += edit.text; else list.push(edit);
  return list;
}
