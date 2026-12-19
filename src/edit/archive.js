import { parseDocument, buildModel } from '../pipeline.js';
import { isFinished } from '../model/task.js';
// Archiving moves finished top-level tasks, with their parts and notes, from a
// Tasklines list to its archive, another Tasklines file. Tasks go under a heading of
// the same title as their section, made if the archive has none. A section left with
// nothing but blank lines loses its heading too. Prose is never moved.
//
// The list must stand alone afterwards: nothing left in it may name an archived task
// or need a capability only an archived task gave. Archived tasks may still name tasks
// that stay; read with the list, the archive resolves them.
//
// Both texts are read again, and the move is refused unless every task reads back as
// it was: in the list, in the archive, and in the two read together.

const label = task => `${task.key ? `^${task.key} ` : ''}“${task.title}” (line ${task.source?.line})`;
const LIST_ITEM = /^\s|^(?:[-*+]|\d{1,9}[.)])\s/;

// The task and everything within it.
function within(model, task) {
  const out = [task];
  for (let at = 0; at < out.length; at++) out.push(...model.tasks.filter(item => item.parent === out[at].id));
  return out;
}

// Why each of `ids` cannot be archived together with the others, as a Map of id →
// [reason…]; empty when all can. `taken` holds names already used in the archive.
export function archiveProblems(model, ids, { taken = new Set() } = {}) {
  const byId = new Map(model.tasks.map(task => [task.id, task]));
  const moving = new Set(ids.flatMap(id => within(model, byId.get(id)).map(task => task.id)));
  const staying = model.tasks.filter(task => !moving.has(task.id));
  const problems = new Map();
  for (const id of ids) {
    const task = byId.get(id), parts = within(model, task), ours = new Set(parts.map(item => item.id)), reasons = [];
    if (task.parent !== null) reasons.push(`it is part of ${label(byId.get(task.parent))}; archive that instead`);
    else {
      const open = parts.filter(item => !isFinished(item));
      if (open.includes(task)) reasons.push('it is neither done nor cancelled');
      else if (open.length) reasons.push(`it has parts still open: ${open.map(label).join(', ')}`);
      if (parts.some(item => item.recurrence)) reasons.push(task.recurrence ? 'it repeats' : 'it has a repeating part');
      if (parts.some(item => item.source.line < task.source.line || item.source.endLine > task.source.endLine)) reasons.push('its parts are not all within its lines');
    }
    const waiting = staying.filter(other => other.dependsOn.some(item => ours.has(item.id)));
    if (waiting.length) reasons.push(`${waiting.map(label).join(', ')} ${waiting.length === 1 ? 'waits' : 'wait'} for it`);
    for (const capability of new Set(parts.flatMap(item => item.gives))) {
      const needing = staying.filter(other => !isFinished(other) && other.needs.includes(capability));
      const provided = staying.some(other => other.gives.includes(capability)) || model.people.some(person => person.can.includes(capability));
      if (needing.length && !provided) reasons.push(`${needing.map(label).join(', ')} ${needing.length === 1 ? 'needs' : 'need'} “${capability}”, which only it gives`);
    }
    for (const item of parts) if (item.key && taken.has(item.key)) reasons.push(`the name “${item.key}” is already used in the archive`);
    if (reasons.length) problems.set(id, reasons);
  }
  return problems;
}

// The most of `ids` that can be archived together, and why the rest cannot. Leaving
// one out can only hold up others, so this repeats until nothing more drops out.
export function archivable(model, ids, options) {
  let chosen = [...ids];
  const kept = new Map();
  for (;;) {
    const problems = archiveProblems(model, chosen, options);
    if (!problems.size) return { ids: chosen, kept };
    for (const [id, reasons] of problems) kept.set(id, reasons);
    chosen = chosen.filter(id => !problems.has(id));
  }
}

const eolOf = src => /\r\n/.test(src) ? '\r\n' : '\n';
// Lines without their endings, and whether the text ended with one.
function split(src) {
  const lines = src.split(/\r?\n/), final = lines.length > 1 && lines.at(-1) === '';
  if (final) lines.pop();
  return { lines: src === '' ? [] : lines, final };
}
const blank = text => !text.trim();

// Moves the top-level tasks `ids` from `list` to `archive`, both normalized Tasklines
// documents. Returns { list, archive } texts, the lines removed from the list and added
// to the archive, `placed` (each moved task's id in the list → its line in the archive)
// and the titles of sections whose headings went. Throws if anything would not read back.
export async function archiveTasks(list, archive, ids, { today }) {
  const before = await parseDocument(list), stored = await parseDocument(archive);
  if (before.format !== 'tasklines' || stored.format !== 'tasklines') throw new Error('Only Tasklines lists can be archived.');
  const { model } = before, byId = new Map(model.tasks.map(task => [task.id, task]));
  const problems = archiveProblems(model, ids, { taken: new Set(stored.model.tasks.map(task => task.key).filter(Boolean)) });
  if (problems.size) throw new Error([...problems].map(([id, reasons]) => `${label(byId.get(id))} cannot be archived: ${reasons.join('; ')}.`).join(' '));
  const moving = ids.map(id => byId.get(id)).sort((a, b) => a.source.line - b.source.line);
  if (!moving.length) throw new Error('Nothing was chosen to archive.');

  // The list: drop the tasks' lines, then any heading left over nothing.
  const { lines, final } = split(list.src), gone = new Set();
  for (const task of moving) for (let number = task.source.line; number <= task.source.endLine; number++) gone.add(number);
  const sections = model.sections, emptied = [];
  sections.forEach((section, index) => {
    const next = sections[index + 1], end = next ? next.line - 1 : lines.length;
    if (next && next.level > section.level) return; // it has subsections
    const range = Array.from({ length: end - section.line }, (_, at) => section.line + 1 + at);
    if (range.some(number => gone.has(number)) && range.every(number => gone.has(number) || blank(lines[number - 1]))) {
      emptied.push(section);
      gone.add(section.line);
      for (const number of range) gone.add(number);
    }
  });
  // Where a run of lines went, don't leave two blank lines meeting, or blank lines at either end.
  for (let number = 1; number <= lines.length; number++) {
    if (!gone.has(number) || gone.has(number - 1)) continue;
    let last = number;
    while (gone.has(last + 1)) last++;
    const above = number - 1, below = last + 1, isBlank = at => at >= 1 && at <= lines.length && !gone.has(at) && blank(lines[at - 1]);
    if (above < 1) for (let at = below; isBlank(at); at++) gone.add(at);
    else if (below > lines.length) for (let at = above; isBlank(at); at--) gone.add(at);
    else if (isBlank(above) && isBlank(below)) gone.add(below);
  }
  const kept = lines.map((text, at) => ({ text, from: 'list', line: at + 1 })).filter(entry => !gone.has(entry.line));
  const listEol = eolOf(list.src), listSrc = kept.map(entry => entry.text).join(listEol) + (final && kept.length ? listEol : '');

  // The archive: each task under a heading titled as its section was, or before any heading.
  const { lines: stock } = split(archive.src), archiveEol = archive.src ? eolOf(archive.src) : listEol;
  const entries = stock.map((text, at) => ({ text, from: 'archive', line: at + 1 }));
  const filler = text => ({ text, from: null, line: null });
  const groups = new Map();
  for (const task of moving) {
    const section = sections[task.section] ?? null, key = section ? section.title.trim().toLowerCase() : null;
    if (!groups.has(key)) groups.set(key, { section, entries: [] });
    const indent = lines[task.source.line - 1].match(/^\s*/)[0];
    for (let number = task.source.line; number <= task.source.endLine; number++) {
      const text = lines[number - 1];
      if (!blank(text) && !text.startsWith(indent)) throw new Error(`${label(task)} cannot be archived: line ${number} is not indented under it.`);
      groups.get(key).entries.push({ text: blank(text) ? '' : text.slice(indent.length), from: 'list', line: number });
    }
  }
  const place = line => entries.findIndex(entry => entry.from === 'archive' && entry.line === line);
  for (const [key, group] of groups) {
    const index = key === null ? -1 : stored.model.sections.findIndex(item => item.title.trim().toLowerCase() === key);
    let from, to; // the run of entries the tasks go at the end of
    if (key === null) { from = 0; to = stored.model.sections.length ? place(stored.model.sections[0].line) : entries.length; }
    else if (index >= 0) { from = place(stored.model.sections[index].line); to = stored.model.sections[index + 1] ? place(stored.model.sections[index + 1].line) : entries.length; }
    else {
      while (entries.length && blank(entries.at(-1).text)) entries.pop();
      entries.push(...(entries.length ? [filler('')] : []), filler(lines[group.section.line - 1].trim()), filler(''), ...group.entries);
      continue;
    }
    let after = to - 1;
    while (after >= from && blank(entries[after].text)) after--;
    const run = [...(after >= 0 && !LIST_ITEM.test(entries[after].text) ? [filler('')] : []), ...group.entries];
    if (entries[after + 1] && !blank(entries[after + 1].text)) run.push(filler(''));
    entries.splice(after + 1, 0, ...run);
  }
  const archiveSrc = entries.map(entry => entry.text).join(archiveEol) + archiveEol;

  const outcome = await verify({ list, archive, listSrc, archiveSrc, kept, entries, moving, emptied, before, stored, today });
  return {
    list: listSrc, archive: archiveSrc, placed: outcome.placed, emptied: emptied.map(section => section.title),
    removed: [...gone].sort((a, b) => a - b).map(number => ({ line: number, text: lines[number - 1] })),
    added: entries.map((entry, at) => ({ entry, line: at + 1 })).filter(({ entry }) => entry.from !== 'archive').map(({ entry, line }) => ({ line, text: entry.text })),
  };
}

// Everything about a task but where it is and how it points at others.
const own = ({ id: _id, parent: _parent, dependsOn: _dependsOn, section: _section, source: _source, ...rest }) => JSON.stringify(rest);
const plain = ({ source: _source, id: _id, ...rest }) => JSON.stringify(rest);
const normal = message => message.replace(/\bline \d+/g, 'line #');
const REFUSED = 'This archive was not made, because';

// Each task after the move, paired with the task it came from. `origin` gives the
// (from, line) of a line after the move; `starts` finds a task before it by the same.
function pair(afterModel, origin, starts) {
  const pairs = [], seen = new Set();
  for (const task of afterModel.tasks) {
    const was = origin(task.source.line), match = was && starts(was);
    if (!match || seen.has(match)) return null;
    seen.add(match);
    pairs.push([match, task]);
  }
  return pairs;
}
// Do the paired tasks agree, once old ids are mapped to new? `links` compares
// dependencies too; `sections` is [before, after]: each task's section title.
function agree(pairs, { links = true, sections = null } = {}) {
  const ids = new Map(pairs.map(([was, now]) => [was.id, now.id]));
  return pairs.every(([was, now]) => own(was) === own(now)
    && (was.parent === null ? now.parent === null : ids.get(was.parent) === now.parent)
    && (!links || JSON.stringify(was.dependsOn.map(item => ({ ...item, id: ids.get(item.id) ?? null }))) === JSON.stringify(now.dependsOn))
    && (!sections || sections[0](was) === sections[1](now)));
}

async function verify({ list, archive, listSrc, archiveSrc, kept, entries, moving, emptied, before, stored, today }) {
  const listModel = before.model, archiveModel = stored.model;
  const titleOf = model => task => model.sections[task.section]?.title.trim().toLowerCase() ?? null;
  const afterList = (await parseDocument({ ...list, src: listSrc })).model, afterArchive = (await parseDocument({ ...archive, src: archiveSrc })).model;
  const listAt = new Map(listModel.tasks.map(task => [task.source.line, task])), archiveAt = new Map(archiveModel.tasks.map(task => [task.source.line, task]));
  const startsIn = ({ from, line }) => (from === 'list' ? listAt : archiveAt).get(line);

  // The list: every task that stays, as it was, in the same section; only emptied headings gone.
  const listPairs = pair(afterList, line => kept[line - 1], startsIn);
  const gone = new Set(emptied.map(section => section.line));
  const sectionsLeft = listModel.sections.filter(section => !gone.has(section.line)).map(({ title, level }) => ({ title, level }));
  const sectionsOf = model => model.sections.map(({ title, level }) => ({ title, level }));
  if (!listPairs || listPairs.length !== listModel.tasks.length - moving.flatMap(task => within(listModel, task)).length
    || afterList.title !== listModel.title || JSON.stringify(afterList.people.map(plain)) !== JSON.stringify(listModel.people.map(plain))
    || JSON.stringify(sectionsOf(afterList)) !== JSON.stringify(sectionsLeft)
    || !agree(listPairs, { sections: [titleOf(listModel), titleOf(afterList)] }))
    throw new Error(`${REFUSED} the list would not read back as it was, less the archived tasks.`);

  // The archive: what was there, as it was, and each moved task as it was, in a section of the same title.
  const archivePairs = pair(afterArchive, line => entries[line - 1], startsIn);
  if (!archivePairs || archivePairs.length !== archiveModel.tasks.length + (listModel.tasks.length - listPairs.length)
    || afterArchive.title !== archiveModel.title || JSON.stringify(afterArchive.people.map(plain)) !== JSON.stringify(archiveModel.people.map(plain))
    || !agree(archivePairs, { links: false, sections: [task => (listAt.get(task.source.line) === task ? titleOf(listModel) : titleOf(archiveModel))(task), titleOf(afterArchive)] }))
    throw new Error(`${REFUSED} the archive would not read back with every task as it was.`);

  // Read together, every task resolves its names as it did before.
  const eol = '\n', between = ['', '', '# —', ''];
  const together = (archiveText, listText) => ({ ...list, src: [archiveText.replace(/\r?\n$/, ''), ...between, listText].join(eol) });
  const offset = text => text.replace(/\r?\n$/, '').split(/\r?\n/).length + between.length;
  const beforeBoth = (await parseDocument(together(archive.src, list.src))).model, afterBoth = (await parseDocument(together(archiveSrc, listSrc))).model;
  const archiveLines = offset(archive.src), newArchiveLines = offset(archiveSrc);
  const bothAt = new Map(beforeBoth.tasks.map(task => [task.source.line, task]));
  const bothPairs = pair(afterBoth, line => {
    const entry = line <= newArchiveLines ? entries[line - 1] : kept[line - newArchiveLines - 1];
    return entry?.from ? { line: entry.from === 'archive' ? entry.line : entry.line + archiveLines } : null;
  }, ({ line }) => bothAt.get(line));
  if (!bothPairs || bothPairs.length !== beforeBoth.tasks.length || !agree(bothPairs))
    throw new Error(`${REFUSED} read together, the list and archive would not have every task as it was.`);

  // No new problems: none in the list, which must stand alone, and no new errors in the archive.
  const doc = (base, src) => buildModel({ ...base, src }, { today });
  const movedLines = new Set(moving.flatMap(task => Array.from({ length: task.source.endLine - task.source.line + 1 }, (_, at) => task.source.line + at)));
  const serious = (model, severities) => model.diagnostics.filter(item => severities.includes(item.severity)).map(item => `${item.severity}: ${normal(item.message)}`);
  const oldList = await doc(list, list.src), stays = { ...oldList, diagnostics: oldList.diagnostics.filter(item => !movedLines.has(item.line)) };
  const added = (was, now) => { const left = [...was]; return now.filter(item => { const at = left.indexOf(item); if (at < 0) return true; left.splice(at, 1); return false; }); };
  const newInList = added(serious(stays, ['error', 'warning']), serious(await doc(list, listSrc), ['error', 'warning']));
  if (newInList.length) throw new Error(`${REFUSED} the list would gain ${newInList.length === 1 ? 'a problem' : 'problems'}: ${newInList.join(' ')}`);
  const newInArchive = added(serious(await doc(archive, archive.src), ['error']), serious(await doc(archive, archiveSrc), ['error']));
  if (newInArchive.length) throw new Error(`${REFUSED} the archive would gain ${newInArchive.length === 1 ? 'an error' : 'errors'}: ${newInArchive.join(' ')}`);

  return { placed: archivePairs.filter(([was]) => listAt.get(was.source.line) === was && moving.includes(was)).map(([was, now]) => ({ id: was.id, line: now.source.line })) };
}
