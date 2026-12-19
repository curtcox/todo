import { createDialog, element, download, showFailure } from '../vendor/fragment-kit-v0.11.0/src/index.js';
import { FORMATS, formatLabel, formatOf } from './formats/registry.js';
// "Convert": rewrites the list in another format, says what is lost, and
// replaces the source as one undoable edit or saves a file.
export function downloadSource(src, id) {
  const { mime, extensions } = FORMATS.find(format => format.id === id);
  // The iCalendar standard ends lines with CRLF.
  download(new Blob([id === 'ical' ? src.replace(/\r?\n/g, '\r\n') : src], { type: mime }), `todo.${extensions[0]}`);
}
export function createConvertDialog({ worker, getSnapshot, today, onConverted }) {
  const ui = createDialog('Convert to another format', { id: 'convert-dialog' });
  const target = element('select', null, { id: 'convert-target' }), label = element('label', 'Format ');
  for (const item of FORMATS) target.append(element('option', item.label, { value: item.id }));
  label.append(target);
  const note = element('p', null, { id: 'convert-note', role: 'status' }), losses = element('ul', null, { id: 'convert-losses', 'aria-label': 'Not carried over' });
  const preview = element('textarea', null, { id: 'convert-preview', readonly: '', rows: '10', spellcheck: 'false', 'aria-label': 'Converted text' });
  const replace = element('button', 'Replace source', { type: 'button', id: 'convert-apply' }), save = element('button', 'Download', { type: 'button', id: 'convert-download' });
  const buttons = element('div', null, { className: 'td-dialog-actions' });
  buttons.append(replace, save); ui.body.append(label, note, losses, preview, buttons);
  let result = null, controller = null, doc = null;
  async function refresh() {
    controller?.abort(); controller = new AbortController();
    const { signal } = controller;
    result = null; replace.disabled = save.disabled = true; losses.replaceChildren(); preview.value = ''; note.textContent = 'Converting…';
    try {
      const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
      const converted = await worker.run('convert', { doc, target: target.value, today: today(), stamp }, signal);
      if (signal.aborted) return;
      result = converted; preview.value = converted.src;
      note.textContent = converted.losses.length ? `${formatLabel(converted.from)} to ${formatLabel(converted.to)}. Lost or changed:`
        : converted.from === converted.to ? 'The same list, tidied up.' : `${formatLabel(converted.from)} to ${formatLabel(converted.to)}. Every task detail is kept.`;
      for (const loss of converted.losses) losses.append(element('li', loss));
      replace.disabled = save.disabled = false;
    } catch (error) { if (error?.name !== 'AbortError') showFailure(note, error, { doing: 'Converting the list' }); }
  }
  target.addEventListener('change', refresh);
  replace.onclick = () => { const done = result; ui.dialog.close(); if (done) onConverted(done); };
  save.onclick = () => { if (result) downloadSource(result.src, result.to); };
  ui.dialog.addEventListener('close', () => controller?.abort());
  return { dialog: ui.dialog, open() {
    doc = getSnapshot();
    const from = formatOf(doc.todo.format, doc.src).id;
    if (target.value === from) target.value = FORMATS.find(item => item.id !== from).id;
    ui.open(); void refresh();
  } };
}
