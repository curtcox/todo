import { createConfig, createUrlState } from '../vendor/fragment-kit-v0.12.0/src/index.js';
import { normalize, isDefault } from './document.js';
import { AI } from './ai-type.js';
import { app } from './app-config.js';

export const config = createConfig(app);
export const type = { type: 'todo', settingsKeys: [], fileName: 'todo.json', contentType: 'application/json', normalize, isDefault, ai: { ...AI } };
export const urlState = createUrlState({ config, type, named: true });
// Presentation, not document state: which workspace panel fills the window.
export const VIEWS = Object.freeze(['split', 'source', 'tasks']);
