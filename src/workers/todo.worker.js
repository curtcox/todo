import { buildModel } from '../pipeline.js';
// Parses and analyzes off the main thread. The client terminates this worker on
// cancellation or deadline, so a runaway parse never blocks the editor.
const JOBS = { build: ({ doc, today }) => buildModel(doc, { today }) };
self.onmessage = async ({ data: { id, kind, ...payload } }) => {
  try { self.postMessage({ id, result: await JOBS[kind](payload) }); }
  catch (error) { self.postMessage({ id, error: String(error?.message ?? error) }); }
};
