import { markdownEditor } from './markdown/edit.js';
import { editTodotxt } from './todotxt/edit.js';
import { editOrg } from './org/edit.js';
import { editTaskpaper } from './taskpaper/edit.js';
import { editXit } from './xit/edit.js';
import { editIcal } from './ical/edit.js';
import { editMermaid } from './mermaid/edit.js';
// Format id → (src, task, change, today) → [{ from, to, text }] replacements.
export const EDITORS = { tasklines: markdownEditor('tasklines'), gfm: markdownEditor('gfm'), obsidian: markdownEditor('obsidian'), todotxt: editTodotxt, org: editOrg, taskpaper: editTaskpaper, xit: editXit, ical: editIcal, mermaid: editMermaid };
