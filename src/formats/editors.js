import { markdownEditor, addMarkdownTask } from './markdown/edit.js';
import { editTodotxt } from './todotxt/edit.js';
import { editOrg } from './org/edit.js';
import { editTaskpaper } from './taskpaper/edit.js';
import { editXit } from './xit/edit.js';
import { editIcal } from './ical/edit.js';
import { editMermaid } from './mermaid/edit.js';
// Format id → (src, task, change, today) → [{ from, to, text }] replacements.
export const EDITORS = { tasklines: markdownEditor('tasklines'), gfm: markdownEditor('gfm'), obsidian: markdownEditor('obsidian'), todotxt: editTodotxt, org: editOrg, taskpaper: editTaskpaper, xit: editXit, ical: editIcal, mermaid: editMermaid };

// Which edits each format can make, as `kind` or `kind:value`. All can tick, untick and set due dates.
export const editKind = change => change.kind === 'status' ? `status:${change.value}` : change.kind;
const BASIC = ['status:done', 'status:open', 'due'];
const kinds = (...more) => new Set([...BASIC, ...more]);
// Only Tasklines renews repeating tasks: its every: describes, and nothing else
// happens on completion. Obsidian's Tasks plugin, for one, adds a new line instead.
export const EDIT_KINDS = { tasklines: kinds('status:active', 'status:cancelled', 'start', 'after', 'who', 'note', 'renew'), gfm: kinds('who', 'note'), obsidian: kinds('status:active', 'status:cancelled', 'who', 'note'),
  todotxt: kinds(), org: kinds(), taskpaper: kinds(), xit: kinds(), ical: kinds(), mermaid: kinds() };
// Format id → (src, model, spec) → { edit, line, section }: adds a task. Only Tasklines so far.
export const ADDERS = { tasklines: addMarkdownTask };
