import { buildModel } from '../../src/pipeline.js';
import { normalize } from '../../src/document.js';
export const TODAY = '2027-03-05';
export const build = (src, todo = {}) => buildModel(normalize({ src, todo }), { today: TODAY });
export const named = (model, title) => { const task = model.tasks.find(item => item.title === title); if (!task) throw new Error(`No task “${title}” in: ${model.tasks.map(item => item.title).join(' | ')}`); return task; };
export const messages = model => model.diagnostics.map(item => `${item.severity} ${item.line}: ${item.message}`);
