import { createShell, mountMobileTabs, createStorage, LocalDrafts, RenderScheduler, HashBinStore,
  HashBinPanel, createShareDialog, createQrDialog, OfflineClient, download, element,
  openLibrary, createLibraryPanel, createDiagnosticsCollector, createFeedbackPanel, showFailure, recordStep } from '../vendor/fragment-kit-v0.12.1/src/index.js';
import { config, type, urlState, VIEWS } from './config.js';
import { examples } from './examples.js';
import { FORMATS, formatOf, detect } from './formats/registry.js';
import { renderView } from './render/view.js';
import { createTodoWorker } from './worker-client.js';
import { difference } from './edit/index.js';
import { createDuePicker } from './due-picker.js';
import { localToday } from './model/dates.js';
import { LAYOUT_LABELS } from './model/layouts.js';
import { createConvertDialog, downloadSource } from './convert-dialog.js';
import { standalonePage } from './export.js';
import { createEditor } from './editor/index.js';

const diagnostics = createDiagnosticsCollector();
// A model provider's sign-in returns here. Its code is taken off the address first.
let aiCallback = false, aiCallbackError;
try { if (new URLSearchParams(location.search).has('code') || new URLSearchParams(location.search).has('error')) aiCallback = (await import('../vendor/fragment-kit-v0.12.1/src/ai/index.js')).handleAiCallback(); } catch (error) { aiCallbackError = error; }
let tabs, feedback, ask, asking, lists, listing;

const source = createEditor(document.getElementById('source'), { onInput: () => changed() });
const format = document.getElementById('format');
for (const { id, label } of FORMATS) format.append(element('option', label, { value: id }));
const layout = document.getElementById('layout'), show = document.getElementById('show');
for (const [id, label] of Object.entries(LAYOUT_LABELS)) layout.append(element('option', label, { value: id }));
const view = document.getElementById('todo-view'), status = document.getElementById('app-status');
const workspace = document.getElementById('workspace');
let current = type.normalize(examples[0].document);
const snapshot = () => type.normalize({ src: source.value, todo: { ...current.todo, format: format.value, layout: layout.value, show: show.value } });
const fingerprint = () => JSON.stringify(snapshot());
let savedQR = null, pendingQrSave = false;

function toggleFullscreen() {
  if (document.fullscreenElement) void document.exitFullscreen();
  else void workspace.requestFullscreen?.().catch(error => { showFailure(status, error, { doing: 'Opening full screen' }); });
}
const shell = createShell({ config, actions: [
  { label: 'Share', id: 'share-open', onClick: () => share.open() },
  { label: 'QR code', id: 'qr-open', onClick: () => qr.open(savedQR?.fingerprint === fingerprint() ? savedQR.href : urlState.build(snapshot()).href) },
  ...(config.ai ? [{ label: 'Ask AI', id: 'ask-open', extra: true, onClick: () => loadAsk().then(() => ask.open(), error => { showFailure(status, error, { doing: 'Opening Ask AI' }); }) }] : []),
  { label: 'Full screen', id: 'fullscreen-toggle', extra: true, onClick: toggleFullscreen },
] });
// Named lists. Its label says which list is open, so it stays in the bar.
const listsButton = element('button', 'Lists', { type: 'button', id: 'lists-open' });
listsButton.onclick = () => void openLists();
shell.header.querySelector('.fk-brand').after(listsButton);
// Downloads stay under More at every width so the toolbar fits on one line.
for (const [label, id, save] of [
  ['Convert…', 'convert-open', () => convert.open()],
  ['Print', 'print', () => window.print()],
  ['Download web page', 'download-html', async () => {
    if (!shown) { status.textContent = 'The list is still being drawn. Please try again.'; return; }
    try { download(new Blob([await standalonePage(view, shown.model.title ?? 'Todo')], { type: 'text/html' }), 'todo.html'); } catch (error) { showFailure(status, error, { doing: 'Downloading the page' }); }
  }],
  ['Download source', 'download-source', doc => downloadSource(doc.src, formatOf(doc.todo.format, doc.src).id)],
  ['Download document', 'download-document', doc => download(new Blob([urlState.documents.serialize(doc)], { type: 'application/json' }), 'todo.json')],
]) {
  const button = element('button', label, { type: 'button', id });
  button.onclick = () => save(snapshot());
  shell.drawer.body.append(button);
}
const drafts = new LocalDrafts({ storage: createStorage({ prefix: config.storagePrefix }), key: 'document' });
const ui = {}; // what the reader has chosen that is not part of the document
let shown = null; // what the Tasks panel is showing
const worker = createTodoWorker();
const scheduler = new RenderScheduler({ delay: 120,
  render: async (doc, { signal }) => ({ doc, model: await worker.run('build', { doc, today: localToday() }, signal) }),
  onResult: ({ doc, model }) => { shown = { doc, model }; source.setFormat(model.format); source.setDiagnostics(model.diagnostics); renderView(model, view, ui); },
  onStatus: (state, detail) => {
    view.setAttribute('aria-busy', String(state === 'waiting' || state === 'rendering'));
    if (state === 'error') {
      const problem = element('p', '', { className: 'td-error', role: 'alert' });
      view.replaceChildren(problem); showFailure(problem, detail instanceof Error ? detail : new Error(String(detail)), { doing: 'Drawing the list' });
    }
  } });
let loadRevision = 0, lastNavigationEvent = location.href;
function apply(doc, cid) {
  current = type.normalize(doc); delete ui.month; ask?.cancel();
  source.setValue(current.src); format.value = current.todo.format; layout.value = current.todo.layout; show.value = current.todo.show;
  scheduler.schedule(snapshot(), {}, true); drafts.opened(); lists?.opened(snapshot());
  if (cid) {
    const href = urlState.link(location.href, cid);
    history.replaceState(null, '', href); savedQR = { fingerprint: fingerprint(), href };
  }
}
const store = new HashBinStore({ config, type });
let libraryPanel = null;
const hashbin = new HashBinPanel({ store, urlState, getSnapshot: snapshot, getFingerprint: fingerprint, container: shell.drawer.body,
  onLoad: async (doc, cid) => { ++loadRevision; urlState.cancel(); apply(doc, cid); await libraryPanel?.opened(doc, { kind: 'cid', source: cid }); },
  onDetached: result => { void libraryPanel?.published(result); void feedback?.published(result); },
  onSaved: (cid, savedFingerprint, href) => {
    urlState.cancel();
    history.replaceState(null, '', href); savedQR = { fingerprint: savedFingerprint, href }; qr.setLink(href);
    if (pendingQrSave) { pendingQrSave = false; hashbin.dialog.close(); qr.open(href); }
  } });
const library = await openLibrary({ config, type }).catch(error => { showFailure(status, error, { doing: 'Opening the library' }); return null; });
const reopen = doc => { ++loadRevision; hashbin.cancelLoad(); urlState.cancel(); apply(doc); history.replaceState(null, '', urlState.build(doc, { view: currentView() }).href); };
if (library) libraryPanel = createLibraryPanel({ library, store, urlState, getSnapshot: snapshot, getFingerprint: fingerprint, shell, drafts, onLoad: reopen });
const share = createShareDialog({ urlState, getSnapshot: snapshot, onSave: () => hashbin.openSave() });
const qr = createQrDialog({ config, urlState, onLoad: outcome => outcome.kind === 'cid' ? hashbin.load(outcome.cid) : navigate(outcome.href),
  onSave: () => { pendingQrSave = true; qr.dialog.close(); void hashbin.openSave(); } });
hashbin.dialog.addEventListener('close', () => { pendingQrSave = false; });
drafts.mount(shell.drawer.body, doc => { reopen(doc); status.textContent = 'Saved work restored.'; void libraryPanel?.opened(doc, { record: false }); });

function changed() {
  lastNavigationEvent = null;
  ++loadRevision; hashbin.cancelLoad(); libraryPanel?.changed();
  try { current = snapshot(); } catch (error) { showFailure(status, error, { doing: 'Reading the list' }); return; }
  status.textContent = '';
  scheduler.schedule(current); urlState.write(current, { view: currentView() }); lists?.changed(current);
  const saved = drafts.attempt(current, true); shell.draftStatus.textContent = saved ? 'Draft saved on this device' : 'Draft could not be saved';
}
format.addEventListener('change', changed); layout.addEventListener('change', changed); show.addEventListener('change', changed);

// Quick edits: each becomes one small, undoable change to the source, or is refused.
const editWorker = createTodoWorker();
async function edit(task, change) {
  const { doc, model } = shown, fresh = () => source.value === doc.src;
  try {
    if (!fresh()) throw new Error('The list changed while you were editing it. Please try again.');
    const { src } = await editWorker.run('edit', { doc, task, change, today: doc.todo.today ?? localToday() });
    if (!fresh()) throw new Error('The list changed while you were editing it. Please try again.');
    if (src !== doc.src) source.splice(difference(doc.src, src));
    recordStep('edited a task', { kind: change.kind, format: model.format });
  } catch (error) { renderView(model, view, ui); showFailure(status, error, { doing: 'Drawing the list' }); }
}
const duePicker = createDuePicker({ onPick: (task, value) => edit(task, { kind: 'due', value }) });
view.addEventListener('change', event => {
  const id = event.target.dataset.tick;
  if (id) void edit(id, { kind: 'status', value: event.target.checked ? 'done' : 'open' });
});
view.addEventListener('click', event => {
  const id = event.target.closest('[data-due]')?.dataset.due;
  const month = event.target.closest('[data-month]')?.dataset.month;
  if (month) { ui.month = month; renderView(shown.model, view, ui); }
  if (id) duePicker.open(shown.model.tasks.find(task => task.id === id));
});

const convert = createConvertDialog({ worker: createTodoWorker(), getSnapshot: snapshot, today: localToday, onConverted: ({ src, to }) => {
  // Auto where it will do, so that undoing the conversion brings the old format back too.
  format.value = detect(src) === to ? 'auto' : to;
  source.replace(src); changed();
} });

// Clicking a task (but not a control in it) or a problem selects its source
// lines. Only an explicit button leaves the Tasks view when the source is hidden.
view.addEventListener('click', event => {
  const target = event.target.closest('[data-line]');
  if (!target || event.target.closest('a, input, [data-due], [data-month], select, label, summary') || getSelection()?.toString()) return;
  const selected = tabs?.getView(), visible = selected === 'split' || selected === 0;
  if (!visible) { if (!target.dataset.goto) return; tabs.select(0); }
  source.selectLines(Number(target.dataset.line), Number(target.dataset.endLine));
});

// The `view` query flag names the panel that fills the workspace: split, source
// or tasks. It is presentation, so it travels in the URL but not the document.
const panelViews = ['source', 'tasks'];
function currentView() {
  const selected = tabs?.getView();
  return selected === undefined ? undefined : selected === 'split' ? undefined : panelViews[selected];
}
function showView(name) {
  if (!tabs || !VIEWS.includes(name ?? 'split')) return;
  const index = panelViews.indexOf(name);
  if (index >= 0) tabs.select(index); else tabs.select('split');
}
let viewsReady = false; // tabs report a view on mount, before the link's own view is read
function recordView(index) {
  if (!viewsReady) return;
  const url = new URL(location.href), name = index === -1 ? null : panelViews[index];
  if (name) url.searchParams.set('view', name); else url.searchParams.delete('view');
  if (url.href !== location.href) { history.replaceState(history.state, '', url.href); lastNavigationEvent = location.href; }
}

async function navigate(href = location.href) {
  const revision = ++loadRevision; urlState.cancel(); hashbin.cancelLoad(); libraryPanel?.cancelLoad(); scheduler.cancel();
  status.textContent = '';
  try {
    const intent = urlState.parse(href);
    if (intent.kind === 'publish') {
      const result = await hashbin.published(intent.hash);
      if (result?.snapshot && result.error) history.replaceState(null, '', urlState.build(result.snapshot).href);
      return;
    }
    if (intent.kind === 'named') {
      // The link names a list on the reader's own account, or invites them to one.
      // Nothing is contacted until they choose Load or Join.
      apply(examples[0].document, null);
      await openLists(intent);
      return;
    }
    if (intent.kind === 'report') {
      apply(examples[0].document, null);
      void libraryPanel?.opened(examples[0].document, { record: false });
      feedback?.openViewer(intent.cid);
      return;
    }
    let doc;
    if (intent.kind === 'cid') doc = await store.load(intent.cid);
    else if (intent.kind === 'example') {
      const example = examples.find(value => value.id === intent.id);
      if (!example) throw new Error('This example could not be found.');
      doc = example.document;
    } else doc = intent.doc ?? examples[0].document;
    if (revision !== loadRevision) return;
    apply(doc, intent.kind === 'cid' ? intent.cid : null);
    recordStep('opened a list', { from: intent.kind, format: doc.todo.format });
    if (intent.view) showView(intent.view);
    if (intent.kind === 'cid') void libraryPanel?.opened(doc, { kind: 'cid', source: intent.cid });
    else if (intent.doc) void libraryPanel?.opened(doc, { kind: 'link' });
    else void libraryPanel?.opened(doc, { record: false });
    if (intent.kind === 'example') history.replaceState(null, '', urlState.build(doc, { run: intent.run, view: intent.view }).href);
    else if (href !== location.href) {
      const incoming = new URL(href), here = new URL(location.href);
      // Canonical/recovery QR links load in place even on the other deployment.
      here.search = incoming.search; here.hash = incoming.hash;
      history.replaceState(null, '', here.href);
    }
  } catch (error) { if (revision === loadRevision) showFailure(status, error, { doing: 'Opening the link' }); }
}

const panels = [{ label: 'Source', panel: document.getElementById('editor-panel') }, { label: 'Tasks', panel: document.getElementById('preview-panel') }];
tabs = mountMobileTabs({ desktop: true, panels, container: workspace, onChange: recordView });

const offline = new OfflineClient({ onStatus: result => { shell.offlineStatus.textContent = result.ready ? 'Available offline' : result.unsupported ? 'Offline setup unavailable in this browser' : result.error ?? 'Offline copy incomplete'; }, onUpdate: () => { update.hidden = false; } });
feedback = createFeedbackPanel({
  config, type, urlState, store, collector: diagnostics,
  getSnapshot: snapshot,
  getExtra: () => ({ loadRevision, ...current.todo, view: currentView() ?? 'split' }),
  appVersion: 'todo-0.2.0',
  shell, autoOpenReport: false, onOpenDocument: reopen,
});
const repair = element('button', 'Repair offline copy', { type: 'button', id: 'offline-repair' });
repair.onclick = () => offline.repair().catch(error => { showFailure(status, error, { doing: 'Repairing the offline copy' }); });
const update = element('button', 'Update and reload', { type: 'button', id: 'offline-update' }); update.hidden = true;
update.onclick = () => { drafts.attempt(snapshot()); navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true }); offline.activateUpdate(); };
shell.drawer.body.append(repair, update);

function navigateFromEvent(event) {
  // WebKit emits both popstate and hashchange for a fragment navigation. Consume
  // a one-use Publish callback once, and ignore events for URLs already replaced.
  if (event.type === 'hashchange' && event.newURL !== location.href) return;
  if (lastNavigationEvent === location.href) return;
  lastNavigationEvent = location.href;
  void navigate();
}
window.addEventListener('hashchange', navigateFromEvent);
window.addEventListener('popstate', navigateFromEvent);
if (!aiCallback && !aiCallbackError) await navigate();
viewsReady = true; recordView(tabs.getView() === 'split' ? -1 : tabs.getView());
if (aiCallbackError) showFailure(status, aiCallbackError, { doing: 'Connecting an AI account' });
document.body.dataset.ready = 'true';
// The optional AI loads once the list is up, so that it never delays it.
function loadAsk() {
  return asking ??= import('./ask.js').then(async ({ createAsk }) => {
    ask = await createAsk({ config, type, examples, urlState, storage: createStorage({ prefix: config.storagePrefix }), settings: shell.drawer.body, today: localToday, getSnapshot: snapshot, getFingerprint: fingerprint,
      onApply: doc => { current = type.normalize(doc); format.value = doc.todo.format; layout.value = doc.todo.layout; show.value = doc.todo.show; source.replace(doc.src); changed(); } });
  }).catch(error => { asking = null; throw error; });
}
if (config.ai) void loadAsk().catch(() => {}); // Ask AI tries again and reports the problem
// So do named lists, which also need to know what is on screen.
function loadLists() {
  return listing ??= import('./lists.js').then(async ({ createLists }) => {
    const created = await createLists({ config, type, store, getSnapshot: snapshot, button: listsButton, show: (doc, why) => {
      const previous = snapshot(), view = currentView();
      ++loadRevision; hashbin.cancelLoad(); libraryPanel?.cancelLoad(); apply(doc);
      if (JSON.stringify(previous) !== JSON.stringify(snapshot())) urlState.commit(doc, { previous, view });
      lastNavigationEvent = location.href;
      const kept = drafts.attempt(doc, true); shell.draftStatus.textContent = kept ? 'Draft saved on this device' : 'Draft could not be saved';
      if (why !== 'loaded') created.changed(doc);
      void libraryPanel?.opened(doc, { record: false });
      status.textContent = 'Use Back to return to the list you had.';
    } });
    lists = created; lists.opened(snapshot());
  }).catch(error => { listing = null; throw error; });
}
function openLists(intent) { return loadLists().then(() => lists.open(intent), error => { showFailure(status, error, { doing: 'Opening Lists' }); }); }
void loadLists().catch(() => {});
void offline.init().catch(error => { showFailure(shell.offlineStatus, error, { doing: 'Setting up the offline copy' }); });
