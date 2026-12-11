import { emptyTask } from '../../model/task.js';
import { TASK_FIELDS, readField, assignFields } from '../fields.js';
// TaskPaper: projects end in a colon, tasks start with a dash, anything else is
// a note, and tabs show what belongs to what.
const any = text => text;
// Other apps add times after dates.
const dated = ([property, read]) => [property, text => read(/^\d{4}-\d\d-\d\d[ T]\d/.test(text) ? text.slice(0, 10) : text)];
const SPECS = { ...TASK_FIELDS, due: dated(TASK_FIELDS.due), start: dated(TASK_FIELDS.start), defer: dated(TASK_FIELDS.start), done: dated(TASK_FIELDS.done), created: dated(TASK_FIELDS.created), priority: ['priority', any] };
const TAG = /(?<=^|\s)@([\p{L}\p{N}_.-]+)(?:\(((?:\\.|[^()\\])*)\))?(?=\s|$)/gu;

export function taskpaper(src) {
  const result = { title: null, sections: [], tasks: [], people: [], diagnostics: [] };
  let stack = [], section = null, offset = 0;
  src.split('\n').forEach((raw, at) => {
    const from = offset, line = at + 1, text = raw.trimEnd(), body = text.trimStart();
    offset += raw.length + 1;
    if (!body) return;
    const lead = text.length - body.length, indent = text.slice(0, lead).replace(/\t/g, '    ').length;
    while (stack.length && stack.at(-1).indent >= indent) stack.pop();
    const tagless = body.replace(/(?:\s+@[\p{L}\p{N}_.-]+(?:\((?:\\.|[^()\\])*\))?)+$/u, '');
    const isTask = /^-(?:\s|$)/.test(body), isProject = !isTask && tagless.endsWith(':') && tagless.length > 1;
    const parent = stack.findLast(item => item.index !== null);
    if (!isTask && !isProject) {
      const owner = parent && result.tasks[parent.index];
      if (owner) { owner.notes += (owner.notes ? '\n' : '') + body; owner.source.endLine = line; }
      return;
    }
    // A plain top-level project is a section. Others are tasks, whose parts are what is in them.
    if (isProject && indent === 0) section = null;
    if (isProject && indent === 0 && tagless === body) {
      result.sections.push({ title: body.slice(0, -1).trim(), level: 2, line });
      section = result.sections.length - 1; stack.push({ indent, index: null });
      return;
    }
    const warn = message => result.diagnostics.push({ severity: 'warning', line, message });
    const start = from + lead + (isTask ? 1 : 0), words = text.slice(lead + (isTask ? 1 : 0));
    const task = { ...emptyTask(), parent: parent?.index ?? null, section: indent === 0 && isTask ? null : section, waitsForParts: isProject }, fields = [], spans = {};
    let title = isProject ? words.slice(0, tagless.length - 1) : words, finished = false;
    title = title.replace(TAG, '');
    for (const match of words.matchAll(TAG)) {
      const name = match[1].toLowerCase(), value = match[2]?.replace(/\\(.)/g, '$1').trim(), span = { from: start + match.index, to: start + match.index + match[0].length };
      const read = value ? readField(SPECS, name, match[0], value) : null;
      if (name === 'done') { finished = true; spans.done ??= span; }
      if (/^cancell?ed$/.test(name)) task.status = 'cancelled';
      else if (read?.error) { warn(read.error.replace('read as text', 'ignored')); if (name !== 'done') task.tags.push(match[0]); }
      else if (read) { fields.push({ ...read, ...span }); spans[name] ??= span; }
      else if (name !== 'done') task.tags.push(match[0]);
    }
    if (finished && task.status !== 'cancelled') task.status = 'done';
    assignFields(task, fields, warn);
    stack.push({ indent, index: result.tasks.length });
    result.tasks.push({ ...task, title: title.replace(/\s+/g, ' ').trim(), source: { line, endLine: line, from, end: from + text.length, fields: spans } });
  });
  return result;
}
