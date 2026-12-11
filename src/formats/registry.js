// Format metadata and dependency-free detection. Each format registers here, in
// its parser, editor, guide, examples, source highlighting and tests together.
export const FORMATS = Object.freeze([
  { id: 'tasklines', label: 'Tasklines', extensions: ['md'], mime: 'text/markdown' },
  { id: 'gfm', label: 'GitHub checklist', extensions: ['md'], mime: 'text/markdown' },
  { id: 'obsidian', label: 'Obsidian Tasks', extensions: ['md'], mime: 'text/markdown' },
  { id: 'todotxt', label: 'todo.txt', extensions: ['txt'], mime: 'text/plain' },
]);
export const FORMAT_IDS = Object.freeze(['auto', ...FORMATS.map(format => format.id)]);

const BOX = /^\s*(?:[-*+]|\d{1,9}[.)])\s+\[.\](?=\s|$)/u;
const ONLY_TASKLINES = /\s\^[A-Za-z][\w-]*(?=\s|$)|^\s*(?:[-*+]|\d{1,9}[.)])\s+\[[/-]\]\s/, ID = /\sid:\S/;
const FIELD = /\s(?:due|start|done|created|after|needs|gives|who|est|every):\S/;
const OBSIDIAN = /[📅📆🗓🛫⏳➕✅❌🔁🆔⛔🔺⏫🔼🔽⏬]/u;
export function detect(src) {
  const lines = src.split(/\r?\n/).filter(line => line.trim()), boxes = lines.filter(line => BOX.test(line));
  if (boxes.some(line => OBSIDIAN.test(line))) return 'obsidian';
  if (lines.some(line => /^\s*[-*+]\s+@[A-Za-z]/.test(line)) || boxes.some(line => ONLY_TASKLINES.test(line))) return 'tasklines';
  if (boxes.some(line => FIELD.test(line)) && !boxes.some(line => ID.test(line))) return 'tasklines';
  if (boxes.length) return 'gfm';
  if (lines.length && !lines.some(line => /^#{1,6}\s|^\s*[-*+]\s/.test(line))) return 'todotxt';
  return 'tasklines';
}
export const resolveFormat = (format, src) => format === 'auto' ? detect(src) : format;
export const formatOf = (format, src) => FORMATS.find(item => item.id === resolveFormat(format, src));
export const formatLabel = id => FORMATS.find(format => format.id === id)?.label ?? id;
