import { parseMarkdown, wordPattern } from './parse.js';
import { TASK_FIELDS, NAME } from '../fields.js';
const { id: _id, img: _img, ...FIELDS } = TASK_FIELDS;
const TASKLINES = {
  boxes: { ' ': 'open', x: 'done', X: 'done', '/': 'active', '-': 'cancelled' },
  people: true, fields: FIELDS, word: wordPattern(FIELDS, [String.raw`\^${NAME}`, String.raw`#[\p{L}][\p{L}\p{N}_/-]*`, '!high', '!low']),
};
export const tasklines = src => parseMarkdown(src, TASKLINES);
