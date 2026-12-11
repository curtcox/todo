import { emptyTask } from '../../model/task.js';
import { TASK_FIELDS, readField, assignFields } from '../fields.js';
import { checkImageURL } from '../../model/images.js';
import { isDate } from '../../model/dates.js';
// A subset of Org: headlines with TODO keywords, planning lines, properties and
// checkboxes. Headlines without a keyword are sections.
const CANCELLED = /^(?:CANCELL?ED|KILL(?:ED)?|DROPPED|ABANDONED)$/, ACTIVE = /^(?:STARTED|DOING|STRT|IN[-_]?PROGRESS)$/;
const STAMP = /(CLOSED|DEADLINE|SCHEDULED):[ \t]*([<[])(\d{4}-\d\d-\d\d)((?:[ \t]+[^\s\d+.\-\]>]+)?)([^\]>]*)[\]>]/g;
const PLANNED = { CLOSED: 'done', DEADLINE: 'due', SCHEDULED: 'start' };
const PROPERTIES = { NEEDS: TASK_FIELDS.needs, GIVES: TASK_FIELDS.gives, WHO: TASK_FIELDS.who, IMAGE: TASK_FIELDS.img, EFFORT: ['estimate', effort], CREATED: ['created', text => TASK_FIELDS.created[1](text.replace(/^[<[]/, '').slice(0, 10))] };
const LINK = /\[\[([^\][]+)\](?:\[([^\][]+)\])?\]/g, PICTURE = /\.(?:png|jpe?g|gif|svg|webp|avif)$/i;

// 1:30, or 90min, 3h, 2d.
function effort(text) {
  const clock = /^(\d{1,4}):([0-5]\d)$/.exec(text);
  return clock ? Number(clock[1]) + Number(clock[2]) / 60 : TASK_FIELDS.est[1](text.replace(/min$/, 'm'));
}
// keyword → { status, sequence }
function readKeywords(lines) {
  const words = new Map();
  const add = text => {
    const [first, second] = text.split('|').map(part => part.trim().split(/\s+/).filter(Boolean).map(word => word.replace(/\([^)]*\)$/, '')));
    const done = second ?? first.splice(-1);
    const status = word => done.includes(word) ? (CANCELLED.test(word) ? 'cancelled' : 'done') : ACTIVE.test(word) ? 'active' : 'open';
    const pick = wanted => [...first, ...done].find(word => status(word) === wanted) ?? null;
    const sequence = { open: pick('open'), done: pick('done') };
    for (const word of [...first, ...done]) if (!words.has(word)) words.set(word, { status: status(word), sequence });
  };
  for (const line of lines) { const match = /^#\+(?:SEQ_|TYP_)?TODO:\s*(\S.*)$/i.exec(line); if (match) add(match[1]); }
  if (!words.size) add('TODO | DONE');
  return words;
}

export function org(src) {
  const lines = src.split('\n').map(line => line.replace(/\r$/, '')), keywords = readKeywords(lines);
  const result = { title: null, sections: [], tasks: [], people: [], diagnostics: [] }, extras = new Map();
  let stack = [{ level: 0, task: null, section: null, ordered: false }], list = [], stage = 'body', skip = null, hidden = 0, offset = 0;
  const add = (task, container, kind) => {
    const index = result.tasks.push(task) - 1;
    if (container.ordered && container[kind] !== undefined) task.after.push({ index: container[kind] });
    container[kind] = index;
    extras.set(task, []);
    return index;
  };
  lines.forEach((text, at) => {
    const from = offset, line = at + 1, eol = src[from + text.length] === '\r' ? '\r\n' : '\n', here = stack.at(-1), task = here.task === null ? null : result.tasks[here.task];
    offset = from + text.length + eol.length;
    const warn = message => result.diagnostics.push({ severity: 'warning', line, message });

    const head = /^(\*+)[ \t]+(.*)$/.exec(text);
    if (head) {
      const level = head[1].length;
      list = []; skip = null; stage = 'planning';
      if (hidden && level > hidden) return;
      hidden = 0;
      let start = text.length - head[2].length, rest = head[2];
      const word = /^\S+/.exec(rest)?.[0] ?? '', known = keywords.get(word);
      if (known) { const cut = /^\S+[ \t]*/.exec(rest)[0].length; rest = rest.slice(cut); }
      if (/^COMMENT(?:\s|$)/.test(rest)) { hidden = level; return; }
      const priority = /^\[#([A-Z0-9]{1,2})\][ \t]*/.exec(rest);
      if (priority) rest = rest.slice(priority[0].length);
      const tags = /(?:^|[ \t]+):([\p{L}\p{N}_@#%:]+):[ \t]*$/u.exec(rest);
      if (tags) rest = rest.slice(0, tags.index);
      stack = stack.filter(item => item.level < level);
      const container = stack.at(-1);
      const { title, images } = readText(rest);
      if (!known) {
        result.sections.push({ title, level, line });
        stack.push({ level, task: container.task, section: result.sections.length - 1, ordered: false });
        stage = 'section';
        return;
      }
      const item = { ...emptyTask(), title, images, status: known.status, parent: container.task, section: container.section, priority: priority?.[1] ?? null, tags: tags ? tags[1].split(':').filter(Boolean) : [],
        source: { line, endLine: line, from, lineEnd: from + text.length, eol, indent: '', keyword: { from: from + start, to: from + start + word.length }, sequence: known.sequence, planning: null, fields: {}, stamps: {} } };
      stack.push({ level, task: add(item, container, 'head'), section: container.section, ordered: false });
      return;
    }
    if (hidden) return;
    const title = /^#\+TITLE:\s*(.*\S)/i.exec(text);
    if (title) { result.title = result.title ? `${result.title} ${title[1]}` : title[1]; return; }

    // Only the line right after a headline can plan it, and only then can a property drawer follow.
    if (stage === 'planning' && /^[ \t]*(?:CLOSED|DEADLINE|SCHEDULED):/.test(text)) {
      stage = 'section';
      const { source } = task, lead = /^[ \t]*/.exec(text)[0];
      source.endLine = line; source.indent = lead;
      source.planning = { from: from + lead.length, to: from + text.trimEnd().length, lineEnd: from + text.length };
      for (const match of text.matchAll(STAMP)) {
        const [raw, label, , date, day, more] = match, key = PLANNED[label];
        if (!isDate(date)) { warn(`“${raw}” is not a real date, so it is ignored.`); continue; }
        if (source.fields[key]) continue;
        task[key] = date;
        const inner = from + match.index + raw.indexOf(date);
        source.fields[key] = { from: from + match.index, to: from + match.index + raw.length }; source.stamps[key] = { from: inner, to: inner + date.length + day.length };
        const repeat = /(?:\.\+|\+\+|\+)\d+[hdwmy]/.exec(more);
        if (repeat && label !== 'CLOSED') task.recurrence = repeat[0];
      }
      return;
    }
    if ((stage === 'planning' || stage === 'section') && /^[ \t]*:PROPERTIES:[ \t]*$/i.test(text)) {
      stage = 'properties';
      if (task?.source && result.tasks.at(-1) === task) { task.source.endLine = line; if (!task.source.planning) task.source.indent = /^[ \t]*/.exec(text)[0]; }
      return;
    }
    if (stage === 'properties') {
      if (/^[ \t]*:END:[ \t]*$/i.test(text)) { stage = 'body'; return; }
      const match = /^[ \t]*:([^\s:]+):[ \t]*(.*?)[ \t]*$/.exec(text);
      if (!match) return;
      const key = match[1].toUpperCase(), value = match[2];
      if (key === 'ORDERED') { here.ordered = Boolean(value) && value !== 'nil'; return; }
      // A section's other properties do not belong to the task it is within.
      if (!task || result.tasks.at(-1) !== task || !value) return;
      task.source.endLine = line;
      const span = { raw: `${key}: ${value}`, from, to: from + text.length };
      if (key === 'ID' || (key === 'CUSTOM_ID' && task.key === null)) task.key = value;
      else if (key === 'BLOCKER') {
        const ids = /^ids\(([^()]*)\)$/.exec(value);
        if (ids) for (const [, quoted, plain] of ids[1].matchAll(/"([^"]*)"|([^\s",]+)/g)) task.after.push({ key: (quoted ?? plain).replace(/^id:/, '') });
        else warn('Only the BLOCKER form ids(…) is understood, so this one is ignored.');
      } else {
        const read = readField(PROPERTIES, key, span.raw, value);
        if (read?.error) warn(read.error.replace('read as text', 'ignored')); else if (read) extras.get(task).push({ ...read, ...span, adds: true, value: Array.isArray(read.value) ? read.value : [read.value], single: !Array.isArray(read.value) });
      }
      return;
    }
    stage = 'body';

    // Blocks and other drawers hold no tasks or notes.
    if (skip) { if (skip.test(text)) skip = null; return; }
    const block = /^[ \t]*#\+BEGIN_(\S+)/i.exec(text), name = block?.[1].replace(/[^\w-]/g, '');
    if (block) { skip = new RegExp(String.raw`^[ \t]*#\+END_${name}`, 'i'); return; }
    if (/^[ \t]*:[\w-]+:[ \t]*$/.test(text)) { skip = /^[ \t]*:END:[ \t]*$/i; return; }
    if (/^[ \t]*(?:#(?:\s|\+|$)|CLOCK:)/.test(text) || !text.trim()) return;

    const indent = /^[ \t]*/.exec(text)[0].replace(/\t/g, '        ').length;
    while (list.length && list.at(-1).indent >= indent) list.pop();
    const item = /^([ \t]*)(?:[-+]|\d+[.)]|[ \t]\*)[ \t]+(?:\[@\d+\][ \t]+)?/.exec(text);
    if (item) {
      const body = text.slice(item[0].length), box = /^\[([ xX-])\](?:[ \t]+|$)/.exec(body);
      if (box) {
        const parent = list.findLast(entry => entry.index !== null), read = readText(body.slice(box[0].length));
        const entry = { ...emptyTask(), title: read.title, images: read.images, status: { ' ': 'open', '-': 'active' }[box[1]] ?? 'done', parent: parent ? parent.index : here.task, section: here.section,
          source: { line, endLine: line, from, box: from + item[0].length + 1, dateless: true, fields: {} } };
        list.push({ indent, index: add(entry, parent ?? here, 'box') });
        return;
      }
      list.push({ indent, index: null });
    }
    const owner = list.findLast(entry => entry.index !== null), target = owner ? result.tasks[owner.index] : task;
    if (!target) return;
    const read = readText(text);
    target.source.endLine = line; target.images.push(...read.images);
    if (read.title) target.notes += (target.notes ? '\n' : '') + read.title;
  });
  for (const [task, fields] of extras) {
    const warn = message => result.diagnostics.push({ severity: 'warning', line: task.source.line, message });
    assignFields(task, fields.map(field => field.single ? { ...field, adds: false, value: field.value[0] } : field), warn);
  }
  return result;
}
// Links become Markdown's, which the views draw; bare picture links become pictures.
function readText(text) {
  const images = [];
  const title = text.replace(/[ \t]*\[(?:\d*\/\d*|\d*%)\](?=\s|$)/g, '').replace(LINK, (raw, target, label) => {
    const web = /^https?:/.test(target);
    if (!label && web && PICTURE.test(target)) { const checked = checkImageURL(target); if (checked.ok) { images.push({ url: checked.url, alt: '' }); return ''; } }
    if (!label) return web ? target : raw;
    return web && !/[\s()]/.test(target) ? `[${label}](${target})` : label;
  }).replace(/[ \t]{2,}/g, ' ').trim();
  return { title, images };
}
