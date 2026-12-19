import { createServices } from '../vendor/fragment-kit-v0.11.0/src/connect/index.js';
import { createNamedDocuments, createNamedPanel } from '../vendor/fragment-kit-v0.11.0/src/named/index.js';
import { createDialog, createStorage } from '../vendor/fragment-kit-v0.11.0/src/index.js';
import { createTodoWorker } from './worker-client.js';
// Named lists (/groceries): saved and loaded by name, from any device, and by the
// people invited. Creating this contacts nothing; every request follows a click.
// `show(doc, why)` puts a document in the editor. `button` opens the dialog and
// says which list is open.
export async function createLists({ config, type, store, getSnapshot, show, button }) {
  const services = await createServices({ config, type }), storage = createStorage({ prefix: config.storagePrefix }), worker = createTodoWorker({ deadline: 15000 });
  const { dialog, body, open } = createDialog('Lists', { id: 'lists-dialog' });
  let panel = null;
  const label = current => {
    button.textContent = current ? `/${current.name}${current.changed ? ' •' : ''}` : 'Lists';
    button.setAttribute('aria-label', current ? `Lists: /${current.name}${current.changed ? ', changes not saved' : ''}` : 'Lists');
    panel?.refresh();
  };
  const named = services?.available ? createNamedDocuments({ services, store, storage, confirmUpTo: 0.02, onChange: label, merge: payload => worker.run('merge', payload) }) : null;
  panel = createNamedPanel({ named, services, storage, container: body, getDocument: getSnapshot, link: new URL('./', location.href).href, noun: 'list',
    describe: (before, after) => worker.run('changes', { before, after }),
    show: (doc, { why }) => show(doc, why) });
  return {
    changed: doc => named?.changed(doc),
    opened: doc => named?.opened(doc),
    open(intent) { panel.open(intent); dialog.open || open(); },
  };
}
