import { markdownEditor } from './markdown/edit.js';
import { editTodotxt } from './todotxt/edit.js';
// Format id → (src, task, change, today) → [{ from, to, text }] replacements.
export const EDITORS = { tasklines: markdownEditor('tasklines'), gfm: markdownEditor('gfm'), obsidian: markdownEditor('obsidian'), todotxt: editTodotxt };
