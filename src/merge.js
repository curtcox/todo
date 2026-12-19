import { parseDocument } from './pipeline.js';
import { mergeDocuments } from '../vendor/fragment-kit-v0.10.0/src/core/merge.js';
import { resolveFormat } from './formats/registry.js';
// Combines two versions of a list that were both made from `base`. DOM-free.
// The text is merged line by line, then read again as tasks: the result is used
// only if it holds exactly the tasks both sides ended up with. Anything else is
// a clash for the reader to settle, with `reason` saying what went wrong.
export async function mergeLists({ base, mine, theirs, prefer = 'mine' }) {
  const merged = mergeDocuments({ base, mine, theirs, prefer, once: true }), { doc, conflicts } = merged;
  if (![base.todo.format, theirs.todo.format].includes(mine.todo.format) && theirs.todo.format !== base.todo.format) return { doc, clean: false, conflicts: [], reason: 'You each chose a different format.' };
  if (!conflicts.length) {
    const reason = await unlike({ base, mine, theirs, doc });
    return { doc, clean: !reason, conflicts, reason };
  }
  // A side can be preferred line by line only if the rest still reads as both meant it.
  for (const side of ['mine', 'theirs']) {
    const reason = await unlike({ base, mine, theirs, doc: side === prefer ? doc : mergeDocuments({ base, mine, theirs, prefer: side, once: true }).doc, settled: true });
    if (reason) return { doc, clean: false, conflicts: [], reason };
  }
  return { doc, clean: false, conflicts, reason: null };
}

/** What a side did to a list, one line of text for each task. */
export async function listChanges({ before, after }) {
  const format = resolveFormat(after.todo.format, after.src), [from, to] = await Promise.all([before, after].map(doc => read(doc, format)));
  const gone = [...from.tasks], lines = [], unmatched = [];
  for (const task of to.tasks) { const at = gone.findIndex(item => item.sign === task.sign); if (at >= 0) gone.splice(at, 1); else unmatched.push(task); }
  for (const task of unmatched) {
    let at = gone.findIndex(item => task.key !== null && item.key === task.key);
    if (at < 0) at = gone.findIndex(item => item.title === task.title);
    if (at < 0) { lines.push(`Added: ${task.title}`); continue; }
    const [old] = gone.splice(at, 1);
    lines.push(old.status !== task.status ? `${STATUS[task.status] ?? 'Changed'}: ${task.title}` : old.title !== task.title ? `Renamed: ${old.title} → ${task.title}` : `Changed: ${task.title}`);
  }
  for (const task of gone) lines.push(`Removed: ${task.title}`);
  if (!lines.length && before.src !== after.src) lines.push('Text around the tasks changed.');
  return lines.length > 20 ? [...lines.slice(0, 20), `… and ${lines.length - 20} more`] : lines;
}
const STATUS = { done: 'Done', open: 'Reopened', active: 'Started', cancelled: 'Cancelled' };

/** A list's tasks and people, each with a signature that does not depend on where it is. */
async function read(doc, format) {
  const { model } = await parseDocument({ ...doc, todo: { ...doc.todo, format } });
  const byId = new Map(model.tasks.map(task => [task.id, task])), name = id => { const task = byId.get(id); return task ? task.key ?? task.title : null; };
  const tasks = model.tasks.map(({ id: _id, source: _source, parent, dependsOn, section, ...own }) => ({ key: own.key, title: own.title, status: own.status,
    sign: JSON.stringify([own, name(parent), section === null ? null : model.sections[section]?.title ?? null, dependsOn.map(item => [name(item.id), item.type, item.lag])]) }));
  return { title: model.title, tasks, people: model.people.map(({ id: _id, source: _source, ...own }) => ({ title: `@${own.key}`, sign: JSON.stringify(own) })),
    // Without the line numbers, which move when the other side adds a line.
    problems: new Set(model.diagnostics.filter(item => item.severity !== 'info').map(item => item.message.replace(/\bline \d+/g, 'another line'))) };
}
const count = items => { const all = new Map(); for (const { sign } of items) all.set(sign, (all.get(sign) ?? 0) + 1); return all; };

/** Why `doc` is not what both sides meant, or null. `settled`: some lines clashed and one side was taken there. */
async function unlike({ base, mine, theirs, doc, settled = false }) {
  const format = resolveFormat(doc.todo.format, doc.src);
  const [was, left, right, now] = await Promise.all([base, mine, theirs, doc].map(item => read(item, format)));
  for (const problem of now.problems) if (!left.problems.has(problem) && !right.problems.has(problem)) return `Together they would have a problem: ${problem}`;
  for (const kind of ['tasks', 'people']) {
    const [b, m, t, n] = [was, left, right, now].map(list => count(list[kind])), titles = new Map([was, left, right, now].flatMap(list => list[kind].map(item => [item.sign, item.title])));
    for (const sign of new Set([...b.keys(), ...m.keys(), ...t.keys(), ...n.keys()])) {
      const before = b.get(sign) ?? 0, mineBy = (m.get(sign) ?? 0) - before, theirsBy = (t.get(sign) ?? 0) - before, got = (n.get(sign) ?? 0) - before;
      // Both made the same change: once is enough, and twice (added in two places) is kept.
      const together = [mineBy + theirsBy, Math.sign(mineBy) === Math.sign(theirsBy) ? Math.sign(mineBy) * Math.max(Math.abs(mineBy), Math.abs(theirsBy)) : 0];
      const fine = settled ? (m.get(sign) ?? 0) + (t.get(sign) ?? 0) + before > 0 || got === 0 : got >= Math.min(...together) && got <= Math.max(...together);
      if (!fine) return `You both changed ${kind === 'tasks' ? 'the same task' : 'the same person'}, or what it belongs to: ${titles.get(sign)}`;
    }
  }
  return null;
}
