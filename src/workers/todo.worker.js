import { buildModel } from '../pipeline.js';
import { convertDocument } from '../convert/index.js';
import { editDocument } from '../edit/index.js';
import { mergeLists, listChanges } from '../merge.js';
// Parses and analyzes off the main thread. The client terminates this worker on
// cancellation or deadline, so a runaway parse never blocks the editor.
const JOBS = { build: ({ doc, today }) => buildModel(doc, { today }), convert: ({ doc, target, today, stamp }) => convertDocument(doc, target, { today, stamp }),
  edit: ({ doc, task, change, today }) => editDocument(doc, task, change, today),
  merge: mergeLists, changes: listChanges };
self.onmessage = async ({ data: { id, kind, ...payload } }) => {
  try { self.postMessage({ id, result: await JOBS[kind](payload) }); }
  catch (error) { self.postMessage({ id, error: String(error?.message ?? error) }); }
};
self.postMessage({ started: true });
