import { WORD_FIELDS } from './fields.js';
// Format metadata and detection, without loading a parser. Each format registers here, in
// its parser, editor, guide, examples, source highlighting and tests together.
export const FORMATS = Object.freeze([
  { id: 'tasklines', label: 'Tasklines', extensions: ['md'], mime: 'text/markdown' },
  { id: 'gfm', label: 'GitHub checklist', extensions: ['md'], mime: 'text/markdown' },
  { id: 'obsidian', label: 'Obsidian Tasks', extensions: ['md'], mime: 'text/markdown' },
  { id: 'todotxt', label: 'todo.txt', extensions: ['txt'], mime: 'text/plain' },
  { id: 'org', label: 'Org-mode', extensions: ['org'], mime: 'text/plain' },
  { id: 'taskpaper', label: 'TaskPaper', extensions: ['taskpaper'], mime: 'text/plain' },
  { id: 'xit', label: '[x]it!', extensions: ['xit'], mime: 'text/plain' },
  { id: 'ical', label: 'iCalendar', extensions: ['ics'], mime: 'text/calendar' },
  { id: 'mermaid', label: 'Mermaid Gantt', extensions: ['mmd'], mime: 'text/plain' },
]);
export const FORMAT_IDS = Object.freeze(['auto', ...FORMATS.map(format => format.id)]);

const BOX = /^\s*(?:[-*+]|\d{1,9}[.)])\s+\[.\](?=\s|$)/u;
const ONLY_TASKLINES = /\s\^[A-Za-z][\w-]*(?=\s|$)|^\s*(?:[-*+]|\d{1,9}[.)])\s+\[[/-]\]\s/, ID = /\sid:\S/;
const FIELD = new RegExp(String.raw`\s(?:${WORD_FIELDS.join('|')}):\S`);
const REFERENCE = /\sref:"?(?:https?:\/\/|[a-f0-9]{7,64}(?=[",\s]|$))/i;
const OBSIDIAN = /[📅📆🗓🛫⏳➕✅❌🔁🆔⛔🔺⏫🔼🔽⏬]/u;
const ORG = /^\*+\s+(?:TODO|DONE)(?:\s|$)|^\*{2,}\s|^#\+(?:TITLE|title|(?:SEQ_|TYP_)?TODO):|^\s*:PROPERTIES:\s*$/;
const TASKPAPER = /^(?!\s*-\s)\s*\S.*:(?:\s+@\S.*)?$|^\s*-\s.*\s@(?:done|due|start|today|flag)\b/;
export function detect(src) {
  const lines = src.split(/\r?\n/).filter(line => line.trim()), boxes = lines.filter(line => BOX.test(line));
  if (/^BEGIN:VCALENDAR\s*$/i.test(lines[0] ?? '')) return 'ical';
  if (/^gantt\s*$/.test(lines.filter(line => !/^\s*%%/.test(line))[0]?.trim() ?? '') || (lines[0] === '---' && lines.some(line => /^gantt\s*$/.test(line)))) return 'mermaid';
  if (lines.some(line => ORG.test(line))) return 'org';
  if (boxes.some(line => OBSIDIAN.test(line))) return 'obsidian';
  if (lines.some(line => /^\s*[-*+]\s+@[A-Za-z]/.test(line)) || boxes.some(line => ONLY_TASKLINES.test(line))) return 'tasklines';
  if (boxes.some(line => FIELD.test(line) || REFERENCE.test(line)) && !boxes.some(line => ID.test(line))) return 'tasklines';
  if (boxes.length) return 'gfm';
  if (lines.some(line => /^\[[ x@~?]\](?: |$)/.test(line))) return 'xit';
  if (!lines.some(line => /^#{1,6}\s/.test(line)) && lines.some(line => /^\s*-\s/.test(line)) && lines.some(line => TASKPAPER.test(line))) return 'taskpaper';
  if (lines.length && !lines.some(line => /^#{1,6}\s|^\s*[-*+]\s/.test(line))) return 'todotxt';
  return 'tasklines';
}
export const resolveFormat = (format, src) => format === 'auto' ? detect(src) : format;
export const formatOf = (format, src) => FORMATS.find(item => item.id === resolveFormat(format, src));
export const formatLabel = id => FORMATS.find(format => format.id === id)?.label ?? id;
