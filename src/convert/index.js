import { parseDocument } from '../pipeline.js';
import { loadParser } from '../formats/parsers.js';
import { finishModel } from '../model/task.js';
import { outline, level, interval } from './shared.js';
import { toMarkdown } from './markdown.js';
import { toTodotxt, toTaskpaper, toXit } from './plain.js';
import { toOrg } from './org.js';
import { toMermaid } from './mermaid.js';
import { toIcal } from './ical.js';
// Rewrites a document in another format. What is lost is never declared by the
// writers: the result is read back and compared, so nothing can go unreported.
export const WRITERS = { tasklines: toMarkdown('tasklines'), gfm: toMarkdown('gfm'), obsidian: toMarkdown('obsidian'), todotxt: toTodotxt, org: toOrg, taskpaper: toTaskpaper, xit: toXit, mermaid: toMermaid, ical: toIcal };

export async function convertDocument(doc, target, { today, stamp = `${today.replaceAll('-', '')}T000000Z` }) {
  const { format, model } = await parseDocument(doc);
  const src = WRITERS[target](model, { today: doc.todo.today ?? today, stamp });
  return { src, from: format, to: target, losses: compare(model, finishModel((await loadParser(target))(src))) };
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), sorted = list => [...new Set(list)].sort();
// What a model says, task by task in outline order, free of any format's spelling.
export function facts(model) {
  const rows = outline(model), tasks = rows.flatMap(section => section.rows.map(row => ({ ...row, section: section.title }))), index = new Map(tasks.map(({ task }, at) => [task.id, at]));
  return { title: model.title, sections: rows.map(section => section.title).filter(Boolean),
    people: model.people.map(({ key, title, can, free, away, images }) => ({ key, title, can: sorted(can), free: free && sorted(free.map(({ day, hours }) => `${day} ${hours}`)), away, images: images.map(image => image.url) })),
    tasks: tasks.map(({ task, section }) => ({ title: task.title, status: task.status, section, parent: index.get(task.parent) ?? null, dependsOn: sorted(task.dependsOn.map(({ id, type, lag }) => `${index.get(id)} ${type} ${lag}`)),
      created: task.created, start: task.start, due: task.due, done: task.done, priority: level(task.priority), estimate: task.estimate === null ? null : Math.round(task.estimate * 60),
      recurrence: interval(task.recurrence) ?? task.recurrence, needs: sorted(task.needs), gives: sorted(task.gives), assignees: sorted(task.assignees), tags: sorted(task.tags.map(tag => tag.replace(/^[+@#]+/, '').toLowerCase())),
      refs: sorted(task.refs), images: task.images.map(image => image.url), alt: task.images.map(image => image.alt ?? ''), notes: task.notes.split('\n').map(line => line.replace(/^[•+*-] /, '').trim()).filter(Boolean).join('\n'), waits: task.waitsForParts && model.tasks.some(child => child.parent === task.id) })) };
}
const LABELS = { title: 'Wording of titles', parent: 'Which tasks are part of which', dependsOn: 'What tasks wait for', created: 'Creation dates', start: 'Start dates', due: 'Due dates', done: 'Completion dates', priority: 'Priorities', estimate: 'Estimates',
  recurrence: 'Repeats', needs: 'Capabilities needed', gives: 'Capabilities given', assignees: 'Who does what', tags: 'Tags', refs: 'Evidence references', images: 'Pictures', alt: 'Picture descriptions', notes: 'Notes', waits: 'Whether tasks wait for their parts' };
const STATUS = { open: 'open', active: 'in progress', done: 'done', cancelled: 'cancelled', question: 'in question' };
export function compare(before, after) {
  const a = facts(before), b = facts(after), losses = [];
  if (a.tasks.length !== b.tasks.length) return [`The result has ${b.tasks.length} tasks instead of ${a.tasks.length}. Check it before using it.`];
  if (a.title !== b.title) losses.push(a.sections.length === 0 && b.sections.length === 1 && b.sections[0] === a.title ? 'Title (it becomes a heading)' : 'Title');
  else if (!same(a.sections, b.sections)) losses.push('Section headings');
  if (a.title !== b.title && a.sections.length && !same(a.sections, b.sections)) losses.push('Section headings');
  const missing = a.people.filter((person, at) => !same(person, b.people[at])).length;
  if (missing || a.people.length !== b.people.length) losses.push(`People, and when they are free (${a.people.length})`);
  const count = key => a.tasks.filter((task, at) => !same(task[key], b.tasks[at][key])).length, tasks = number => `${number} ${number === 1 ? 'task' : 'tasks'}`;
  const moves = new Map();
  a.tasks.forEach((task, at) => { const now = b.tasks[at].status; if (task.status !== now) { const key = `${STATUS[task.status]}|${STATUS[now]}`; moves.set(key, (moves.get(key) ?? 0) + 1); } });
  for (const [key, number] of moves) { const [was, now] = key.split('|'); losses.push(`${number} ${was} ${number === 1 ? 'task becomes' : 'tasks become'} ${now}`); }
  for (const [key, label] of Object.entries(LABELS)) {
    if (key === 'alt' && count('images')) continue;
    const number = count(key);
    if (!number) continue;
    // Something put where the source said nothing is worth saying separately.
    const added = a.tasks.filter((task, at) => [null, false].includes(task[key]) && !same(task[key], b.tasks[at][key])).length;
    losses.push(`${label} (${tasks(number)}${added ? added === number ? ', added' : `, ${added} of them added` : ''})`);
  }
  return losses;
}
