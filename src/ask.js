import { createDialog, element } from '../vendor/fragment-kit-v0.10.0/src/index.js';
import { createAi, createAskPanel, createAiSettings, createSampleChooser } from '../vendor/fragment-kit-v0.10.0/src/ai/index.js';
import { renderView } from './render/view.js';
import { createTodoWorker } from './worker-client.js';
import { DESCRIBE } from './ai-type.js';
// The optional AI: a dialog to ask for a change, review it and accept it.
// Nothing is sent anywhere until the reader connects a model and allows it.
export async function createAsk({ config, type, examples, urlState, storage, settings, today, getSnapshot, getFingerprint, onApply }) {
  const ai = await createAi({ config, type, storage });
  const ui = createDialog('Ask AI', { id: 'ask-dialog' }), worker = createTodoWorker();
  // Requests say "Friday"; the model cannot otherwise know which one.
  Object.defineProperty(type.ai, 'describe', { configurable: true, enumerable: true,
    get: () => `${DESCRIBE}\nThe real date is ${today()}, a ${new Intl.DateTimeFormat('en', { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${today()}T00:00:00Z`))}.` });
  let drawing = null;
  type.ai.renderProposal = ({ document: doc, container }) => {
    drawing?.abort(); drawing = new AbortController();
    const summary = element('p', 'Drawing the proposed list…'), box = element('div', null, { className: 'todo-view td-proposal', role: 'region', 'aria-label': 'Proposed list', tabindex: '0' });
    container.append(summary, box);
    worker.run('build', { doc, today: today() }, drawing.signal).then(model => {
      // A proposal loads no pictures before it is accepted, and its controls do nothing.
      const count = [...model.tasks, ...model.people].reduce((sum, item) => sum + item.images.length, 0), plain = item => ({ ...item, images: [] });
      renderView({ ...model, tasks: model.tasks.map(plain), people: model.people.map(plain) }, box);
      for (const node of box.querySelectorAll('.td-goto, .is-unset')) node.remove();
      for (const node of box.querySelectorAll('button, input')) node.disabled = true;
      summary.textContent = `The proposed list: ${model.tasks.length} task${model.tasks.length === 1 ? '' : 's'}${count ? `, ${count} picture${count === 1 ? '' : 's'} (shown after accepting)` : ''}.`;
    }).catch(error => { if (error?.name !== 'AbortError') summary.textContent = `The proposal could not be drawn: ${error?.message ?? error}`; });
  };
  const ask = createAskPanel({ ai, type, getSnapshot, getFingerprint, urlState, onApply });
  const chooser = createSampleChooser({ ai, catalog: examples, urlState, container: ask.panel });
  ui.body.append(ask.panel);
  createAiSettings({ ai, container: settings, onChange: () => { void ask.refreshModels(); void chooser.refresh(); } });
  return { dialog: ui.dialog, cancel: ask.cancel, open() { ui.open(); ask.open(); } };
}
