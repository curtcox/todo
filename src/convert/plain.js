import { outline, nameTasks, level, letter, short, est, afterList, tagName, oneLine, join, noteLines, tidy } from './shared.js';
// Writers for todo.txt, TaskPaper and [x]it!.
const dashed = items => items.map(item => item.replace(/[\s,"]+/g, '-'));
const pair = (name, items) => items.length ? `${name}:${items.join(',')}` : null;

export function toTodotxt(model) {
  const names = nameTasks(model, { parents: true }), lines = [];
  for (const { task } of outline(model).flatMap(section => section.rows)) {
    const closed = task.status === 'done' || task.status === 'cancelled', rank = task.priority === null ? null : /^[A-Z]$/.test(task.priority) ? task.priority : letter(task.priority);
    const lead = closed ? ['x', task.done, task.done && task.created] : [rank && `(${rank})`, task.created];
    const repeat = short(task.recurrence) ?? (/^\S+$/.test(task.recurrence ?? '') ? task.recurrence : null);
    lines.push(join([...lead, oneLine(task.title), ...task.tags.map(tag => /^[+@]\S+$/.test(tag) ? tag : tagName(tag) && `+${tagName(tag)}`), closed && rank && `pri:${rank}`, names.has(task.id) && `id:${names.get(task.id)}`, task.parent && `p:${names.get(task.parent)}`,
      pair('after', afterList(task, names)), pair('needs', dashed(task.needs)), pair('gives', dashed(task.gives)), pair('who', dashed(task.assignees)), task.estimate !== null && `est:${est(task.estimate)}`,
      task.start && `t:${task.start}`, task.due && `due:${task.due}`, repeat && `rec:${repeat}`, ...task.images.map(image => `img:${image.url}`)]));
  }
  return tidy(lines);
}

export function toTaskpaper(model) {
  const names = nameTasks(model), lines = [], escape = text => text.replace(/[()\\]/g, '\\$&'), tag = (name, value) => value !== null && value !== '' && `@${name}(${escape(value)})`;
  const sections = outline(model), hasSections = model.sections.length > 0;
  // TaskPaper has no title, so one becomes the project everything is in.
  if (model.title && !hasSections) { lines.push(`${oneLine(model.title).replace(/:+$/, '')}:`); }
  const base = model.title && !hasSections ? 1 : 0;
  for (const { index, title, rows } of sections) {
    if (index !== null) lines.push('', `${oneLine(title).replace(/:+$/, '')}:`);
    for (const { task, depth } of rows) {
      const indent = '\t'.repeat(depth + (index === null ? base : 1)), repeat = short(task.recurrence), quoted = items => items.map(item => /,/.test(item) ? `"${item}"` : item).join(',');
      const tags = [...task.tags.map(text => /^@/.test(text) ? text : tagName(text) && `@${tagName(text)}`), tag('id', names.get(task.id) ?? ''), tag('after', afterList(task, names).join(',')), tag('needs', quoted(task.needs)), tag('gives', quoted(task.gives)), tag('who', dashed(task.assignees).join(',')),
        task.estimate !== null && tag('est', est(task.estimate)), tag('priority', task.priority), tag('start', task.start), tag('due', task.due), repeat && tag('every', repeat), tag('created', task.created), ...task.images.map(image => tag('img', image.url)),
        task.status === 'cancelled' && '@cancelled', task.status === 'done' && (task.done ? `@done(${task.done})` : '@done')];
      const project = task.waitsForParts && indent && task.title;
      lines.push(indent + (project ? join([`${oneLine(task.title)}:`, ...tags]) : join(['-', oneLine(task.title), ...tags])));
      for (const note of noteLines(task)) lines.push(`${indent}\t${note.replace(/^- /, '• ')}`);
    }
  }
  return tidy(lines);
}

export function toXit(model) {
  const names = nameTasks(model, { parents: true }), BOX = { done: 'x', active: '@', cancelled: '~', question: '?' }, lines = [];
  const value = text => /^[\p{L}\p{N}_-]+$/u.test(text) ? text : text.includes('"') ? `'${text.replaceAll("'", '')}'` : `"${text}"`;
  const tag = (name, text) => text !== null && text !== undefined && text !== '' && `#${name}=${value(text)}`;
  const quoted = items => items.map(item => /,/.test(item) ? item.replaceAll(',', ' ') : item).join(',');
  const heading = model.title && !model.sections.length ? oneLine(model.title) : null;
  for (const { index, title, rows } of outline(model)) {
    lines.push('');
    if (index !== null || heading) lines.push(oneLine(title ?? heading));
    for (const { task } of rows) {
      const urgent = level(task.priority), marks = urgent && urgent >= 3 ? '!'.repeat(urgent - 2) : null, repeat = short(task.recurrence);
      lines.push(join([`[${BOX[task.status] ?? ' '}]`, marks, oneLine(task.title), task.due && `-> ${task.due}`,
        ...task.tags.map(text => { const found = /^([\p{L}\p{N}_-]+)=(.+)$/u.exec(text), name = tagName(text); return found ? tag(found[1], found[2]) : name && `#${name}`; }), tag('id', names.get(task.id)), tag('p', names.get(task.parent)), tag('after', afterList(task, names).join(',')),
        tag('needs', quoted(task.needs)), tag('gives', quoted(task.gives)), tag('who', dashed(task.assignees).join(',')), task.estimate !== null && tag('est', est(task.estimate)), tag('start', task.start), tag('created', task.created), tag('done', task.done), repeat && tag('every', repeat), ...task.images.map(image => tag('img', image.url))]));
    }
  }
  return tidy(lines);
}
