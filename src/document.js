import { FORMAT_IDS } from './formats/registry.js';
// The todo document: text source plus app-owned presentation choices. Envelope
// `format` is kit metadata, so the list's own format lives in `todo.format`.
export const LAYOUTS = Object.freeze(['outline']);
export const SHOW = Object.freeze(['all', 'todo', 'done']);
export const DEFAULTS = Object.freeze({ format: 'auto', layout: 'outline', show: 'all', today: null, weekStart: 1 });

export function isDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}
const choice = (values, name) => value => { if (!values.includes(value)) throw new Error(`Unknown todo ${name}: ${String(value)}.`); };
const SETTINGS = {
  format: choice(FORMAT_IDS, 'format'),
  layout: choice(LAYOUTS, 'layout'),
  show: choice(SHOW, 'filter'),
  // null follows the real date; examples pin a day so they never go stale.
  today: value => { if (value !== null && !isDate(value)) throw new Error('Today must be a YYYY-MM-DD date.'); },
  weekStart: value => { if (value !== 0 && value !== 1) throw new Error('Week start must be 0 (Sunday) or 1 (Monday).'); },
};

export function normalize(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('A todo document must be an object.');
  if (typeof value.src !== 'string') throw new Error('Source must be text.');
  const input = value.todo ?? {};
  if (typeof input !== 'object' || Array.isArray(input)) throw new Error('Todo settings must be an object.');
  for (const key of Object.keys(input)) if (!Object.hasOwn(SETTINGS, key)) throw new Error(`Unknown todo setting: ${key}.`);
  const todo = { ...DEFAULTS };
  for (const [key, check] of Object.entries(SETTINGS)) if (input[key] !== undefined) { check(input[key]); todo[key] = input[key]; }
  return { src: value.src, todo };
}
export const isDefault = doc => Object.entries(DEFAULTS).every(([key, value]) => doc.todo[key] === value);
