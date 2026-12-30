#!/usr/bin/env node
// Command-line tools for task lists kept in repositories. See docs/agent-tracking.md.
// Each reads files as Todo does, through src/pipeline.js. FILE defaults to TASKS.md.
//   check [--strict] FILE…   problems as FILE:LINE: severity: message; exits 1 on an
//                            error, or a warning with --strict
//   next [--who name] [--can a,b] [--limit n] FILE
//                            tasks that can be worked on now, best first, with
//                            finished repeating tasks that are due again
//   show REF FILE            one task: its state, what holds it up, what it holds up.
//                            REF is a task's name (^id) or a line number
//   link [--layout l] [--show s] [--view v] [--base URL] FILE
//                            a link that opens the list in Todo, as the app makes it
//   audit [--all] [--fix] [FILE|FOLDER…]
//                            tasks whose state or words mislead (see docs/task-problems.md).
//                            A folder is its TASKS.md, or its subfolders' ones. --fix ticks
//                            outside tasks whose task in the other list is finished
//   agenda --who name [FILE|FOLDER…]
//                            what one person can do across lists, by kind, what holds
//                            up the most first
// Edits, each made through src/edit/, which reads the result back and refuses an
// edit that changes anything but what was asked. An edit that adds errors is refused
// too, and the file is written only if it has not changed since it was read:
//   start REF FILE [--who name]     mark in progress, and assign
//   done REF FILE                   tick, with today's date; renews a repeating task
//   cancel REF FILE                 mark cancelled
//   release REF FILE [--who name]   back to open, and unassign
//   note REF TEXT FILE              add a line to its notes
//   defer REF FILE (--until DATE | --after NAME)
//                                   put off: a start: date, or a task to wait for
//   add TITLE [FIELD…] [--under REF | --section TITLE] [--name id]
//   archive REF… | --section TITLE | --all [--before DATE] [--to FILE]
//                                   move finished tasks to FILE-done.md (see src/edit/archive.js)
// start, done, cancel and release take --note TEXT too. All edits take --dry-run,
// which shows the change without writing it, and --force, which skips the checks of
// whether the edit makes sense (never the read-back, and never archive's checks of
// what would be left behind). --file FILE names the file.
// All take --json, --format id and --today YYYY-MM-DD. Bad arguments exit 2; a
// refused edit or missing task exits 1.
import fs from 'node:fs/promises';
import { realpathSync } from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { parseArgs, promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { buildModel } from '../src/pipeline.js';
import { editDocument, addTask } from '../src/edit/index.js';
import { archiveTasks, archivable, archiveProblems } from '../src/edit/archive.js';
import { NAME } from '../src/formats/fields.js';
import { normalize, LAYOUTS, SHOW } from '../src/document.js';
import { FORMAT_IDS } from '../src/formats/registry.js';
import { isDate, localToday, addDays } from '../src/model/dates.js';
import { isFinished } from '../src/model/task.js';
import { audit, RULES } from '../src/audit/index.js';
import { agenda, KINDS } from '../src/audit/agenda.js';
import { interval } from '../src/convert/shared.js';

// Installed from GitHub (see docs/agent-tracking.md), this runs as `tasklines`.
const SELF = path.basename(process.argv[1] ?? '') === 'tasklines' ? 'tasklines' : 'node scripts/tasklines.mjs';
const USAGE = `Usage: ${SELF} <command> [options] [FILE]
  check [--strict] FILE…                          report problems
  next [--who name] [--can a,b] [--limit n] FILE  what can be worked on now
  show REF FILE                                   one task, by ^name or line number
  link [--layout l] [--show s] [--view v] [--base URL] FILE
                                                  a link that opens the list in Todo
  audit [--all] [--fix] [FILE|FOLDER…]            tasks whose state or words mislead
  agenda --who name [--limit n] [FILE|FOLDER…]    one person's work across lists
  start REF FILE [--who name]                     mark in progress, and assign
  done REF FILE                                   tick, with today's date
  cancel REF FILE                                 mark cancelled
  release REF FILE [--who name]                   back to open, and unassign
  note REF TEXT FILE                              add a line to a task's notes
  defer REF FILE (--until DATE | --after NAME)    put off, until a date or a task
  add TITLE [FIELD…] [--under REF | --section TITLE] [--name id]
  archive REF… | --section TITLE | --all [--before DATE] [--to FILE]
                                                  move finished tasks to FILE-done.md
start, done, cancel, release and defer take --note TEXT, best in single quotes. Edits take --dry-run and --force.
Options for all: --json, --format id, --today YYYY-MM-DD, --file FILE.
FILE defaults to TASKS.md.`;
const RANK = { error: 2, warning: 1, info: 0 };
class UsageError extends Error {}
const EDITS = new Set(['start', 'done', 'cancel', 'release', 'defer', 'note', 'add', 'archive']);

// Markdown files are read as Tasklines, since any Markdown checklist is one; others are detected.
const formatFor = (file, format) => format ?? (/\.(?:md|markdown)$/i.test(file) ? 'tasklines' : 'auto');

const documentFor = (file, src, { format, today }) => normalize({ src, todo: { format: formatFor(file, format), today } });
async function load(file, { format, today = localToday() } = {}) {
  let src;
  try { src = await fs.readFile(file, 'utf8'); }
  catch (error) { return { file, error: error.code === 'ENOENT' ? 'No such file.' : error.message }; }
  const model = await buildModel(documentFor(file, src, { format, today }), { today });
  return { file, src, model };
}
// Where a list's finished tasks are archived: TASKS.md → TASKS-done.md.
export const archivePath = file => file.replace(/(\.[^./\\]*)?$/, ext => `-done${ext}`);
// The list an archive was made from, if `file` is named like one and the list is there.
const listFor = async file => { const list = file.replace(/-done(\.[^./\\]*)?$/, ext => ext.slice(5)); return list !== file && await fs.access(list).then(() => true, () => false) ? list : null; };
// The names used in a list's archive, if it has one.
async function archivedNames(file, options) {
  const { model } = await load(archivePath(file), { ...options, format: 'tasklines' });
  return new Map((model?.tasks ?? []).filter(task => task.key).map(task => [task.key, task]));
}
// “no task is named …”, and where it went if it was archived.
async function missing(file, ref, options) {
  if (/^\d+$/.test(ref)) return `${file}: no task on line ${ref}.`;
  const name = ref.replace(/^\^/, ''), archived = (await archivedNames(file, options)).get(name);
  return `${file}: no task is named “${name}”.${archived ? ` It was archived: ${archivePath(file)}:${archived.source.line}.` : ''}`;
}
const failing = (model, strict) => model.diagnostics.filter(item => RANK[item.severity] >= (strict ? 1 : 2));

export async function check(files, { strict = false, ...options } = {}) {
  const results = [];
  for (const file of files) {
    const { error, model } = await load(file, options);
    if (error) { results.push({ file, error }); continue; }
    // An archive is read with its list: a name it uses may be a task that stayed there.
    const list = await listFor(file), stayed = list && new Set((await load(list, options)).model?.tasks.map(task => task.key));
    if (stayed) model.diagnostics = model.diagnostics.map(item => {
      const name = item.severity === 'warning' && item.message.match(/^No task is named “(.+)”\.$/)?.[1];
      return name && stayed.has(name) ? { ...item, severity: 'info', message: `“${name}” is in ${list}.` } : item;
    });
    const diagnostics = model.diagnostics.toSorted((a, b) => a.line - b.line || RANK[b.severity] - RANK[a.severity]);
    results.push({ file, format: model.format, tasks: model.tasks.length, people: model.people.length, diagnostics });
  }
  return { ok: !results.some(result => result.error || result.diagnostics.some(item => RANK[item.severity] >= (strict ? 1 : 2))), results };
}

// Priorities differ by format: words, letters (A is highest) or runs of “!”. Lower sorts first.
export function priorityRank(priority) {
  if (!priority) return 0;
  const words = { highest: -2, high: -1, medium: 0, low: 1, lowest: 2 };
  if (Object.hasOwn(words, priority)) return words[priority];
  if (/^[A-Z]$/.test(priority)) return priority.charCodeAt(0) - 66; // A −1, B 0, C 1…
  if (/^!+$/.test(priority)) return -priority.length;
  return 0;
}

// When a finished repeating task is due again: its last done date plus its interval,
// or null if it has no done date or repeats on a rule more complex than an interval.
// A month on from the 31st is the last day of the next month.
export function dueAgain(task) {
  const every = interval(task.recurrence);
  if (!every || !task.done) return null;
  if (every.unit === 'd' || every.unit === 'w') return addDays(task.done, every.n * (every.unit === 'w' ? 7 : 1));
  const [year, month, day] = task.done.split('-').map(Number), months = month - 1 + every.n * (every.unit === 'y' ? 12 : 1);
  const last = new Date(Date.UTC(year, months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, months, Math.min(day, last))).toISOString().slice(0, 10);
}

// Ready and in-progress tasks with no open parts, and finished repeating tasks that
// are due again. Those in progress come first, then by priority, due date (for a
// repeat, when it fell due again) and order in the file. With `who`, only that
// person's tasks and unassigned ones they can do: they can every need that no
// finished task provides.
export function nextTasks(model, { who = null, can = null, limit = 10 } = {}) {
  const byId = new Map(model.tasks.map(task => [task.id, task]));
  const given = new Set(model.tasks.filter(task => task.state === 'done').flatMap(task => task.gives));
  const person = who && model.people.find(item => item.key === who);
  const skills = can ?? person?.can ?? null;
  const open = task => task.children.some(id => !['done', 'cancelled'].includes(byId.get(id).state));
  const mine = task => !who || task.assignees.includes(who) || (!task.assignees.length && (!skills || task.needs.every(need => skills.includes(need) || given.has(need))));
  const again = task => { const date = task.state === 'done' && dueAgain(task); return date && date <= model.today ? date : null; };
  const list = model.tasks.filter(task => (((task.state === 'ready' || task.state === 'active') && !open(task)) || again(task)) && mine(task))
    .map((task, order) => ({ task, order, due: task.due ?? again(task) ?? '9999' }))
    .sort((a, b) => (a.task.state === 'active' ? 0 : 1) - (b.task.state === 'active' ? 0 : 1) || priorityRank(a.task.priority) - priorityRank(b.task.priority)
      || a.due.localeCompare(b.due) || a.order - b.order)
    .map(({ task }) => task);
  return limit > 0 ? list.slice(0, limit) : list;
}

// A link that opens a list in Todo, made by the app's own link writer, so it reads
// back as the app would read it. The list's format is set as the command line reads
// it; today is pinned only when asked, otherwise the app uses the real date.
export async function linkFor(file, { format, today = null, layout, show, view, base } = {}) {
  const { config, urlState, VIEWS } = await import('../src/config.js');
  const choose = (value, values, what) => { if (value !== undefined && !values.includes(value)) throw new UsageError(`Unknown ${what} “${value}”. Use one of: ${values.join(', ')}.`); };
  choose(layout, LAYOUTS, 'layout'); choose(show, SHOW, 'filter'); choose(view, VIEWS, 'view');
  let url;
  try { url = new URL(base ?? config.canonicalOrigin); } catch { throw new UsageError(`“${base}” is not a URL.`); }
  if (!/^https?:$/.test(url.protocol)) throw new UsageError(`“${base}” is not an http or https URL.`);
  const loaded = await load(file, { format, today: today ?? localToday() });
  if (loaded.error) return { file, error: loaded.error };
  const todo = { format: formatFor(file, format), today, ...(layout && { layout }), ...(show && { show }) };
  const { href } = urlState.build({ src: loaded.src, todo }, { url: url.href, view: view === 'split' ? undefined : view });
  return { file, href, length: href.length, todo: normalize({ src: '', todo }).todo, view: view ?? 'split', model: loaded.model };
}

// A task by ^name (with or without the caret) or by any line it spans.
export function findTask(model, ref) {
  const text = String(ref).replace(/^\^/, '');
  if (/^\d+$/.test(text)) {
    // A parent spans its parts' lines too, so the innermost task, the last to start, wins.
    const line = Number(text), spans = model.tasks.filter(task => task.source && line >= task.source.line && line <= (task.source.endLine ?? task.source.line));
    return spans.reduce((best, task) => !best || task.source.line > best.source.line ? task : best, null);
  }
  return model.tasks.find(task => task.key === text) ?? null;
}

const STATUS = { open: '[ ]', active: '[/]', done: '[x]', cancelled: '[-]' };
const hours = value => value < 1 ? `${Math.round(value * 60)}m` : `${Number(value.toFixed(2))}h`;
const quoted = name => /\s/.test(name) ? `"${name}"` : name;
// The plain data an agent needs about a task, without source offsets.
function summary(model, task) {
  const byId = new Map(model.tasks.map(item => [item.id, item]));
  return { name: task.key, line: task.source?.line ?? null, title: task.title, state: task.state, status: task.status, overdue: task.overdue,
    due: task.due, start: task.start, priority: task.priority, who: task.assignees, needs: task.needs, gives: task.gives,
    estimate: task.estimate, tags: task.tags, refs: task.refs, repeats: task.recurrence, done: task.done,
    dueAgain: task.state === 'done' && dueAgain(task) <= model.today ? dueAgain(task) : null, section: model.sections[task.section]?.title ?? null, parent: ref(byId.get(task.parent)) };
}
const ref = task => task ? { name: task.key, line: task.source?.line ?? null, title: task.title, state: task.state } : null;
function line(file, item) {
  const fields = [item.name && `^${item.name}`, item.who.length && `who:${item.who.join(',')}`, item.needs.length && `needs:${item.needs.map(quoted).join(',')}`,
    item.due && `due:${item.due}`, item.estimate !== null && `est:${hours(item.estimate)}`, item.priority && (['high', 'low'].includes(item.priority) ? `!${item.priority}` : `priority:${item.priority}`), item.overdue && '(overdue)', item.dueAgain && `(repeats, due again since ${item.dueAgain})`,
    item.parent && `(part of ${item.parent.name ? `^${item.parent.name}` : `“${item.parent.title}”`})`].filter(Boolean);
  return `${file}:${item.line}: ${STATUS[item.status] ?? `[${item.status}]`} ${item.title}${fields.length ? ' ' + fields.join(' ') : ''}`;
}
const named = item => `${item.name ? `^${item.name} ` : ''}“${item.title}” (line ${item.line}, ${item.state})`;

// What holds a task up, in words, and what it holds up.
export function explain(model, task) {
  const byId = new Map(model.tasks.map(item => [item.id, item]));
  const blockers = task.blockers.map(blocker => {
    const other = ref(byId.get(blocker.id));
    const reason = { task: () => `waits for ${named(other)}${blocker.until ? ` until ${blocker.until}` : ''}`,
      capability: () => `needs “${blocker.capability}”, which ${named(other)} gives when done`,
      gap: () => `needs “${blocker.capability}”, which nobody and nothing provides`,
      parts: () => `waits for its part ${named(other)}`, question: () => 'is an open question' }[blocker.kind]?.() ?? blocker.kind;
    return { kind: blocker.kind, capability: blocker.capability ?? null, task: other, until: blocker.until ?? null, reason };
  });
  const holds = model.tasks.filter(other => other.blockers.some(blocker => blocker.id === task.id)).map(ref);
  const parts = task.children.map(id => ref(byId.get(id)));
  const last = task.source?.endLine ?? task.source?.line;
  const diagnostics = model.diagnostics.filter(item => item.line !== null && item.line >= task.source?.line && item.line <= last);
  return { ...summary(model, task), progress: task.progress, notes: task.notes, blockers, holdsUp: holds, parts, diagnostics };
}

function describe(file, detail) {
  const out = [line(file, detail), `State: ${detail.state}${detail.overdue ? ', overdue' : ''}`];
  if (detail.section) out.push(`Section: ${detail.section}`);
  if (detail.parent) out.push(`Part of: ${named(detail.parent)}`);
  if (detail.progress) out.push(`Progress: ${detail.progress.done} of ${detail.progress.total} parts done`);
  if (detail.repeats) {
    const next = detail.state === 'done' ? dueAgain({ done: detail.done, recurrence: detail.repeats }) : null;
    out.push(`Repeats: ${detail.repeats}${detail.dueAgain ? `; due again since ${detail.dueAgain}` : next ? `; due again on ${next}` : ''}`);
  }
  const list = (title, items) => { if (items.length) out.push(`${title}:`, ...items.map(item => `  - ${item}`)); };
  list('Held up because it', detail.blockers.map(item => item.reason));
  list('Parts', detail.parts.map(named));
  list('Holds up', detail.holdsUp.map(named));
  list('Problems', detail.diagnostics.map(item => `${item.severity}: ${item.message}`));
  if (detail.refs.length) out.push('Evidence:', ...detail.refs.map(value => `  ${value}`));
  if (detail.notes) out.push('Notes:', ...detail.notes.split('\n').map(text => `  ${text}`));
  return out.join('\n');
}

// A free name for a new task, from the first words of its title.
export function freeName(title, model, used = []) {
  const words = title.normalize('NFKD').toLowerCase().replace(/[^a-z0-9\s-]/g, '').split(/[\s-]+/).filter(word => word && !['a', 'an', 'the'].includes(word));
  let base = '';
  for (const word of words) { if (base && (base + word).length > 20) break; base = base ? `${base}-${word}` : word; }
  if (!/^[a-z]/.test(base)) base = base ? `task-${base}` : 'task';
  const taken = new Set([...model.tasks.map(task => task.key), ...used]);
  let name = base;
  for (let count = 2; taken.has(name); count++) name = `${base}-${count}`;
  return name;
}

class Refusal extends Error {}
const STATE_WORDS = { done: 'done', cancelled: 'cancelled', later: 'not started yet', blocked: 'held up', active: 'in progress', ready: 'ready' };
// What to change for each command, after checking the edit makes sense.
// Returns { changes } or { unchanged: reason }.
function plan(command, model, task, { who, note, force, until, after }) {
  const reasons = () => explain(model, task).blockers.map(item => item.reason).join('; ');
  const check = (bad, message) => { if (bad && !force) throw new Refusal(`${message} Use --force to do it anyway.`); };
  const others = task.assignees.filter(name => name !== who);
  const changes = [];
  if (command === 'start') {
    check(task.state === 'done' || task.state === 'cancelled', `“${task.title}” is already ${task.state}.`);
    check(task.state === 'blocked', `“${task.title}” is held up: it ${reasons()}.`);
    check(task.state === 'later', `“${task.title}” does not start until ${task.start}.`);
    check(who && others.length > 0, `“${task.title}” is assigned to ${others.join(', ')}.`);
    if (task.status !== 'active') changes.push({ kind: 'status', value: 'active' });
    if (who && !task.assignees.includes(who)) changes.push({ kind: 'who', value: [...task.assignees, who] });
  } else if (command === 'done' || command === 'cancel') {
    // A repeating task is renewed: ticked again with today's date.
    const value = command === 'done' ? 'done' : 'cancelled', renew = command === 'done' && Boolean(task.recurrence);
    if (renew ? task.status !== 'done' || task.done !== model.today : task.status !== value) {
      const open = task.children.map(id => model.tasks.find(item => item.id === id)).filter(part => part.state !== 'done' && part.state !== 'cancelled');
      check(command === 'done' && open.length > 0, `“${task.title}” has parts still to do: ${open.map(part => `“${part.title}”`).join(', ')}.`);
      changes.push(renew ? { kind: 'renew' } : { kind: 'status', value });
    }
  } else if (command === 'release') {
    check(task.status !== 'active', `“${task.title}” is not in progress; it is ${STATE_WORDS[task.state]}.`);
    if (task.status === 'active') changes.push({ kind: 'status', value: 'open' });
    if (who && task.assignees.includes(who)) changes.push({ kind: 'who', value: others });
  }
  if (command === 'defer') {
    check(task.state === 'done' || task.state === 'cancelled', `“${task.title}” is already ${task.state}.`);
    if (until && until <= model.today) throw new Refusal(`${until} is not in the future.`);
    // Put off, so nobody is working on it.
    if (task.status === 'active') changes.push({ kind: 'status', value: 'open' });
    if (until && task.start !== until) changes.push({ kind: 'start', value: until });
    if (after) {
      const other = model.tasks.find(item => item.key === after);
      if (other && isFinished(other)) throw new Refusal(`“${other.title}” is already ${other.status}, so nothing would wait for it.`);
      if (!other || !task.dependsOn.some(item => item.id === other.id)) changes.push({ kind: 'after', value: after });
    }
    if (!changes.length) return { unchanged: `“${task.title}” is already put off.` };
  }
  if (note) changes.push({ kind: 'note', value: note });
  if (!changes.length && command === 'done' && task.recurrence) return { unchanged: `“${task.title}” repeats, and was already done today.` };
  if (!changes.length) return { unchanged: `“${task.title}” is already ${command === 'start' ? 'in progress' : STATE_WORDS[task.state]}.` };
  return { changes };
}

// Lines that differ between two texts, as { removed, added } with line numbers.
function changedLines(before, after) {
  const old = before.split(/\r?\n/), now = after.split(/\r?\n/);
  let start = 0, end = 0;
  while (start < old.length && start < now.length && old[start] === now[start]) start++;
  while (end < old.length - start && end < now.length - start && old[old.length - 1 - end] === now[now.length - 1 - end]) end++;
  const lines = (list, last) => list.slice(start, list.length - last).map((text, at) => ({ line: start + at + 1, text }));
  return { removed: lines(old, end), added: lines(now, end) };
}

// Writes through a file beside the target, so a reader never sees half a list, and
// only if the file still holds what the edit was made from.
async function write(file, expected, src) {
  if (await fs.readFile(file, 'utf8') !== expected) throw new Refusal(`${file} changed while it was being edited. Nothing was written; try again.`);
  const temporary = path.join(path.dirname(file), `.${path.basename(file)}.${process.pid}.tmp`), { mode } = await fs.stat(file);
  await fs.writeFile(temporary, src, { mode });
  await fs.rename(temporary, file);
}

// Makes one command's edits, checks them, and writes them unless dryRun.
async function editFile(command, file, options, args) {
  const loaded = await load(file, options);
  if (loaded.error) throw new Refusal(`${file}: ${loaded.error}`);
  const { src, model } = loaded, doc = documentFor(file, src, options);
  const errors = failing(model, false);
  if (errors.length && !args.force) throw new Refusal(`${file} has ${errors.length === 1 ? 'an error' : `${errors.length} errors`}, so it was not edited. Run check, or use --force.`);
  let result, target;
  if (command === 'add') {
    const under = args.under ? findTask(model, args.under) : null;
    if (args.under && !under) throw new Refusal(`${file}: no task ${/^\d+$/.test(args.under) ? `on line ${args.under}` : `is named “${args.under.replace(/^\^/, '')}”`}.`);
    const section = args.section === undefined ? null : model.sections.findIndex(item => item.title.trim().toLowerCase() === args.section.trim().toLowerCase());
    if (section === -1) throw new Refusal(`${file}: no section is called “${args.section}”. Sections: ${model.sections.map(item => `“${item.title}”`).join(', ') || 'none'}.`);
    const archived = await archivedNames(file, options), old = args.name && archived.get(args.name);
    if (old) throw new Refusal(`The name “${args.name}” is already used in ${archivePath(file)}, on line ${old.source.line}. Names are not reused.`);
    const name = args.name ?? freeName(args.title, model, archived.keys());
    const added = await addTask(doc, { title: args.title, name, fields: args.fields, under: under?.id ?? null, section }).catch(error => { throw new Refusal(error.message); });
    result = added.src; target = { line: added.line };
  } else {
    const task = findTask(model, args.ref);
    if (!task) throw new Refusal(await missing(file, args.ref, options));
    const steps = command === 'note' ? { changes: [{ kind: 'note', value: args.text }] } : plan(command, model, task, args);
    if (steps.unchanged) return { file, written: false, unchanged: steps.unchanged, task: summary(model, task), removed: [], added: [] };
    result = src;
    for (const change of steps.changes) result = (await editDocument({ ...doc, src: result }, task.id, change, options.today).catch(error => { throw new Refusal(error.message); })).src;
    target = { id: task.id };
  }
  const after = await buildModel({ ...doc, src: result }, { today: options.today });
  const known = new Set(errors.map(item => item.message));
  const added = failing(after, false).filter(item => !known.has(item.message));
  if (added.length) throw new Refusal(`This edit was not made, because it would add ${added.length === 1 ? 'an error' : 'errors'}: ${added.map(item => `line ${item.line}: ${item.message}`).join(' ')}`);
  if (!args.dryRun) await write(file, src, result);
  const task = target.id ? after.tasks.find(item => item.id === target.id) : after.tasks.find(item => item.source?.line === target.line);
  const warnings = after.diagnostics.filter(item => item.line === task.source?.line && item.severity !== 'info');
  return { file, written: !args.dryRun, task: summary(after, task), warnings, ...changedLines(src, result) };
}

// A new archive's first lines: a title after the list's, and where its tasks came from.
const archiveHeader = (file, to, model) => `# ${model.title ? `${model.title}: archive` : 'Archive'}\n\nFinished tasks moved from [${path.basename(file)}](${path.relative(path.dirname(to), file).split(path.sep).join('/')}) by \`tasklines archive\`. Their names are not reused there.\n`;

// The latest done: date in a task and its parts, or null if none has one.
const finishedOn = (model, task) => [task.done, ...model.tasks.filter(item => item.parent === task.id).map(part => finishedOn(model, part))].filter(Boolean).sort().at(-1) ?? null;

// Moves finished tasks to the archive: those named, or every one that can go from a
// section or the whole list. Writes the archive, then the list, unless dryRun.
async function archiveFile(file, options, args) {
  const to = args.to ?? archivePath(file);
  if (path.resolve(to) === path.resolve(file)) throw new Refusal('The archive must be another file.');
  if (formatFor(file, options.format) !== 'tasklines') throw new Refusal(`${file}: only Tasklines lists can be archived.`);
  const loaded = await load(file, options);
  if (loaded.error) throw new Refusal(`${file}: ${loaded.error}`);
  const { src, model } = loaded, errors = failing(model, false);
  if (errors.length && !args.force) throw new Refusal(`${file} has ${errors.length === 1 ? 'an error' : `${errors.length} errors`}, so nothing was archived. Run check, or use --force.`);
  const stored = await load(to, { ...options, format: 'tasklines' });
  if (stored.error && stored.error !== 'No such file.') throw new Refusal(`${to}: ${stored.error}`);
  const archiveSrc = stored.src ?? archiveHeader(file, to, model);
  const archiveModel = stored.model ?? await buildModel(documentFor(to, archiveSrc, { format: 'tasklines', today: options.today }), { today: options.today });
  if (failing(archiveModel, false).length && !args.force) throw new Refusal(`${to} has errors, so nothing was archived. Run check on it, or use --force.`);
  const taken = new Set(archiveModel.tasks.map(task => task.key).filter(Boolean));

  let ids, kept = new Map();
  if (args.refs.length) {
    const tasks = [];
    for (const ref of args.refs) {
      const task = findTask(model, ref);
      if (!task) throw new Refusal(await missing(file, ref, options));
      if (!tasks.includes(task)) tasks.push(task);
    }
    ids = tasks.map(task => task.id);
    const problems = archiveProblems(model, ids, { taken });
    if (problems.size) throw new Refusal([...problems].map(([id, reasons]) => { const task = model.tasks.find(item => item.id === id); return `“${task.title}” (line ${task.source.line}) cannot be archived: ${reasons.join('; ')}.`; }).join('\n'));
  } else {
    const section = args.section === undefined ? null : model.sections.findIndex(item => item.title.trim().toLowerCase() === args.section.trim().toLowerCase());
    if (section === -1) throw new Refusal(`${file}: no section is called “${args.section}”. Sections: ${model.sections.map(item => `“${item.title}”`).join(', ') || 'none'}.`);
    // A repeating task comes back, so a sweep passes over it without saying so.
    const candidates = model.tasks.filter(task => task.parent === null && isFinished(task) && !task.recurrence && (section === null || task.section === section));
    const dated = args.before ? candidates.filter(task => { const on = finishedOn(model, task); if (!on || on >= args.before) kept.set(task.id, [on ? `it was finished on ${on}` : 'it has no done: date']); return on && on < args.before; }) : candidates;
    const chosen = archivable(model, dated.map(task => task.id), { taken });
    ids = chosen.ids;
    for (const [id, reasons] of chosen.kept) kept.set(id, reasons);
  }
  const keptList = [...kept].map(([id, reasons]) => ({ task: summary(model, model.tasks.find(item => item.id === id)), reasons })).sort((a, b) => a.task.line - b.task.line);
  if (!ids.length) return { file, to, written: false, unchanged: `Nothing ${args.section ? `in “${args.section}” ` : ''}can be archived${args.before ? ` from before ${args.before}` : ''}.`, archived: [], kept: keptList, removed: [], added: [] };

  const outcome = await archiveTasks(documentFor(file, src, options), documentFor(to, archiveSrc, { ...options, format: 'tasklines' }), ids, { today: options.today })
    .catch(error => { throw new Refusal(error.message); });
  if (!args.dryRun) {
    // The archive first: if the list then cannot be written, tasks are in both files, never in neither.
    if (stored.src === undefined) {
      const temporary = path.join(path.dirname(to), `.${path.basename(to)}.${process.pid}.tmp`);
      await fs.writeFile(temporary, outcome.archive);
      if (await fs.access(to).then(() => true, () => false)) { await fs.rm(temporary); throw new Refusal(`${to} appeared while it was being made. Nothing was written; try again.`); }
      await fs.rename(temporary, to);
    } else await write(to, stored.src, outcome.archive);
    await write(file, src, outcome.list);
  }
  const after = await buildModel(documentFor(to, outcome.archive, { ...options, format: 'tasklines' }), { today: options.today });
  const archived = outcome.placed.map(({ line }) => summary(after, after.tasks.find(task => task.source?.line === line)));
  return { file, to, written: !args.dryRun, archived, kept: keptList, emptied: outcome.emptied,
    removed: outcome.removed.map(item => ({ file, ...item })), added: outcome.added.map(item => ({ file: to, ...item })) };
}

function archiveReport(outcome) {
  const lines = [];
  if (outcome.unchanged) lines.push(`${outcome.file}: ${outcome.unchanged} Nothing was changed.`);
  else if (!outcome.written) lines.push(`${outcome.file}: not written (--dry-run)`, ...outcome.removed.map(item => `- ${item.file}:${item.line}: ${item.text}`), ...outcome.added.map(item => `+ ${item.file}:${item.line}: ${item.text}`));
  else lines.push(`${outcome.file}: archived ${outcome.archived.length === 1 ? 'one task' : `${outcome.archived.length} tasks`} to ${outcome.to}`, ...outcome.archived.map(item => line(outcome.to, item)));
  if (outcome.emptied?.length) lines.push(`${outcome.written ? 'Removed' : 'Would remove'} the emptied ${outcome.emptied.length === 1 ? 'heading' : 'headings'} ${outcome.emptied.map(title => `“${title}”`).join(', ')}.`);
  for (const { task, reasons } of outcome.kept) lines.push(`Kept ${named(task)}: ${reasons.join('; ')}.`);
  return lines.join('\n');
}

function editReport(outcome) {
  if (outcome.unchanged) return `${line(outcome.file, outcome.task)}\n${outcome.unchanged} Nothing was changed.`;
  const lines = outcome.written ? [line(outcome.file, outcome.task)] : [`${outcome.file}: not written (--dry-run)`,
    ...outcome.removed.map(item => `- ${item.line}: ${item.text}`), ...outcome.added.map(item => `+ ${item.line}: ${item.text}`)];
  for (const item of outcome.warnings) lines.push(`${outcome.file}:${item.line}: ${item.severity}: ${item.message}`);
  return lines.join('\n');
}

const list = text => text.split(',').map(item => item.trim().toLowerCase()).filter(Boolean);
async function main(argv) {
  const { values, positionals } = parseArgs({ args: argv, allowPositionals: true, options: {
    strict: { type: 'boolean' }, json: { type: 'boolean' }, format: { type: 'string' }, today: { type: 'string' },
    who: { type: 'string' }, can: { type: 'string' }, limit: { type: 'string' }, help: { type: 'boolean', short: 'h' },
    file: { type: 'string' }, note: { type: 'string' }, 'dry-run': { type: 'boolean' }, force: { type: 'boolean' },
    until: { type: 'string' }, after: { type: 'string' }, fix: { type: 'boolean' },
    under: { type: 'string' }, section: { type: 'string' }, name: { type: 'string' },
    all: { type: 'boolean' }, before: { type: 'string' }, to: { type: 'string' },
    layout: { type: 'string' }, show: { type: 'string' }, view: { type: 'string' }, base: { type: 'string' },
  } });
  if (values.help) { console.log(USAGE); return 0; }
  const [command, ...rest] = positionals;
  if (values.format && !FORMAT_IDS.includes(values.format)) throw new UsageError(`Unknown format “${values.format}”. Use one of: ${FORMAT_IDS.join(', ')}.`);
  if (values.today && !isDate(values.today)) throw new UsageError('Today must be a YYYY-MM-DD date.');
  if (values.limit && !/^\d+$/.test(values.limit)) throw new UsageError('The limit must be a whole number; 0 means no limit.');
  const options = { format: values.format, today: values.today ?? localToday() }, print = (json, text) => console.log(values.json ? JSON.stringify(json, null, 2) : text);

  if (command === 'check') {
    const outcome = await check(values.file ? [values.file, ...rest] : rest.length ? rest : ['TASKS.md'], { strict: values.strict, ...options });
    print(outcome, report(outcome));
    return outcome.ok ? 0 : 1;
  }
  const who = values.who?.replace(/^@/, '') ?? null;
  if (who !== null && !new RegExp(`^${NAME}$`).test(who)) throw new UsageError(`“${values.who}” is not a name: it starts with a letter and has letters, digits, _ and -.`);
  if (EDITS.has(command)) {
    const takes = { start: 1, done: 1, cancel: 1, release: 1, defer: 1, note: 2 }[command];
    let file = values.file, args;
    if (command === 'archive') {
      const ways = [rest.length > 0, values.section !== undefined, Boolean(values.all)].filter(Boolean).length;
      if (ways !== 1) throw new UsageError('Say what to archive, one way: tasks by ^name or line number, --section TITLE, or --all. The list is --file FILE.');
      if (values.before !== undefined && (rest.length || !isDate(values.before))) throw new UsageError(rest.length ? '--before goes with --section or --all.' : 'Before must be a YYYY-MM-DD date.');
      args = { refs: rest, section: values.section, all: values.all, before: values.before, to: values.to };
    } else if (command === 'add') {
      const [title, ...fields] = rest;
      if (!title) throw new UsageError('Give the new task’s title, then any fields: add "Write the docs" after:check who:claude');
      if (values.under && values.section) throw new UsageError('Use --under or --section, not both.');
      if (values.name !== undefined && !new RegExp(`^${NAME}$`).test(values.name)) throw new UsageError(`“${values.name}” is not a name: it starts with a letter and has letters, digits, _ and -.`);
      args = { title, fields, under: values.under, section: values.section, name: values.name };
    } else {
      if (rest.length < takes) throw new UsageError(command === 'note' ? 'Say which task, then the note: note check "Tests pass on main"' : `Say which task to ${command}: its ^name or a line number.`);
      if (rest.length > takes + 1 || (rest.length === takes + 1 && file)) throw new UsageError(`${command} edits one file.`);
      file ??= rest[takes];
      if (values.note !== undefined && command === 'note') throw new UsageError('note takes its text as an argument, not --note.');
      const after = values.after?.replace(/^\^/, '');
      if (command === 'defer' && Boolean(values.until) === Boolean(after)) throw new UsageError('Say until when, one way: --until DATE or --after NAME.');
      if (values.until && !isDate(values.until)) throw new UsageError('Until must be a YYYY-MM-DD date.');
      args = { ref: rest[0], text: rest[1], who, note: values.note, until: values.until, after };
    }
    try {
      const flags = { ...args, force: values.force, dryRun: values['dry-run'] };
      if (command === 'archive') { const outcome = await archiveFile(file ?? 'TASKS.md', options, flags); print(outcome, archiveReport(outcome)); return 0; }
      const outcome = await editFile(command, file ?? 'TASKS.md', options, flags);
      print(outcome, editReport(outcome));
      return 0;
    } catch (error) {
      if (!(error instanceof Refusal)) throw error;
      if (values.json) console.log(JSON.stringify({ file: file ?? 'TASKS.md', written: false, refused: error.message }, null, 2));
      console.error(error.message);
      return 1;
    }
  }
  if (command === 'link') {
    if (rest.length + (values.file ? 1 : 0) > 1) throw new UsageError('link reads one file.');
    const file = values.file ?? rest[0] ?? 'TASKS.md';
    const { model, ...outcome } = await linkFor(file, { format: values.format, today: values.today ?? null, layout: values.layout, show: values.show, view: values.view, base: values.base });
    if (outcome.error) { console.error(`${file}: error: ${outcome.error}`); return 1; }
    const errors = failing(model, false).length;
    if (errors) console.error(`${file}: ${errors === 1 ? 'one error' : `${errors} errors`}; run check. The app will show ${errors === 1 ? 'it' : 'them'} too.`);
    print(outcome, outcome.href);
    return 0;
  }
  if (command === 'audit' || command === 'agenda') {
    if (command === 'agenda' && !who) throw new UsageError('Say whose work to list: agenda --who curt ..');
    const { lists, errors } = await gather(values.file ? [values.file, ...rest] : rest.length ? rest : ['TASKS.md'], options);
    for (const message of errors) console.error(message);
    if (command === 'agenda') {
      const items = agenda(lists, who), limit = Number(values.limit ?? 10);
      print({ today: options.today, who, lists: lists.length, tasks: items }, agendaReport(items, who, lists.length, limit));
      return errors.length ? 1 : 0;
    }
    let found = audit(lists, { all: values.all });
    const fixed = [];
    if (values.fix) {
      for (const item of found.filter(entry => entry.upstream)) {
        const { dir, name, done } = item.upstream;
        try { await editFile('done', item.file, options, { ref: String(item.name ?? item.line), who, note: `Finished in ${dir} as ^${name}${done ? ` on ${done}` : ''} (tasklines audit --fix)`, dryRun: values['dry-run'] }); fixed.push(item); }
        catch (error) { if (!(error instanceof Refusal)) throw error; console.error(error.message); }
      }
      found = found.filter(item => !fixed.includes(item));
    }
    print({ today: options.today, lists: lists.length, fixed, found }, auditReport(found, fixed, lists.length, values['dry-run']));
    return errors.length || found.some(item => item.level === 'wrong') ? 1 : 0;
  }
  if (command !== 'next' && command !== 'show') throw new UsageError(USAGE);
  const positional = command === 'show' ? rest : [null, ...rest];
  if (values.file) { if (positional.length > 1 + (command === 'show' ? 1 : 0)) throw new UsageError(`${command} reads one file.`); positional[1] = values.file; }
  const [target, file = 'TASKS.md', extra] = positional;
  if (command === 'show' && !target) throw new UsageError('Say which task to show: its ^name or a line number.');
  if (extra !== undefined) throw new UsageError(`${command} reads one file.`);
  const { error, model } = await load(file, options);
  if (error) { console.error(`${file}: error: ${error}`); return 1; }
  const errors = failing(model, false).length;
  if (errors) console.error(`${file}: ${errors === 1 ? 'one error' : `${errors} errors`}; run check. Results may be wrong.`);

  if (command === 'next') {
    const tasks = nextTasks(model, { who, can: values.can ? list(values.can) : null, limit: Number(values.limit ?? 10) }).map(task => summary(model, task));
    print({ file, today: options.today, who, tasks }, tasks.length ? tasks.map(item => line(file, item)).join('\n') : `${file}: nothing can be worked on now${who ? ` by ${who}` : ''}.`);
    return 0;
  }
  const task = findTask(model, target);
  if (!task) { console.error(await missing(file, target, options)); return 1; }
  const detail = explain(model, task);
  print({ file, today: options.today, task: detail }, describe(file, detail));
  return 0;
}

// The lists that files and folders name. A folder is its own TASKS.md or, without one,
// that of each folder in it. Each comes with the names in its archives: TASKS-done.md
// and any done/*.md.
async function gather(places, options) {
  const files = [], errors = [], lists = [];
  const there = file => fs.access(file).then(() => true, () => false);
  for (const place of places) {
    if (!(await fs.stat(place).catch(() => null))?.isDirectory()) { files.push(place); continue; }
    if (await there(path.join(place, 'TASKS.md'))) { files.push(path.join(place, 'TASKS.md')); continue; }
    const inside = [];
    for (const entry of (await fs.readdir(place)).sort()) if (await there(path.join(place, entry, 'TASKS.md'))) inside.push(path.join(place, entry, 'TASKS.md'));
    if (!inside.length) errors.push(`${place}: error: No TASKS.md here or in its folders.`);
    files.push(...inside);
  }
  for (const file of new Set(files)) {
    const { error, model } = await load(file, options);
    if (error) { errors.push(`${file}: error: ${error}`); continue; }
    const folder = path.dirname(path.resolve(file)), archived = await archivedNames(file, options);
    for (const entry of await fs.readdir(path.join(folder, 'done')).catch(() => [])) if (/\.md$/i.test(entry)) {
      const old = await load(path.join(folder, 'done', entry), { ...options, format: 'tasklines' });
      for (const task of old.model?.tasks ?? []) if (task.key && !archived.has(task.key)) archived.set(task.key, task);
    }
    lists.push({ dir: path.basename(folder), file, model, archived, ages: await lineAges(folder, path.basename(file)) });
  }
  return { lists, errors };
}

// How many days ago each line last changed, from git, or null outside a repository.
async function lineAges(folder, name) {
  const { stdout } = await promisify(execFile)('git', ['blame', '--line-porcelain', '--', name], { cwd: folder, maxBuffer: 1 << 28 }).catch(() => ({ stdout: '' }));
  const times = [...stdout.matchAll(/^author-time (\d+)$/gm)].map(match => Number(match[1]) * 1000);
  return times.length ? new Map(times.map((time, at) => [at + 1, Math.max(0, Math.floor((Date.now() - time) / 864e5))])) : null;
}

const labelOf = item => item.name ? `^${item.name}` : `“${item.title}”`;
function auditReport(found, fixed, count, dryRun) {
  const lines = fixed.map(item => `${item.file}:${item.line}: ${dryRun ? 'would tick' : 'ticked'} ${labelOf(item)}: ^${item.upstream.name} is finished in ${item.upstream.dir}`);
  for (const item of found) lines.push(`${item.file}:${item.line}: ${item.rule}: ${labelOf(item)} ${item.message}`);
  const counts = Object.keys(RULES).map(rule => [rule, found.filter(item => item.rule === rule).length]).filter(([, n]) => n);
  lines.push(`${count === 1 ? 'One list' : `${count} lists`}: ${counts.length ? counts.map(([rule, n]) => `${n} ${rule}`).join(', ') : 'nothing found'}.`);
  return lines.join('\n');
}

function agendaReport(items, who, count, limit) {
  const lines = [`# What ${who} can do now`, '', `${items.length === 1 ? 'One task' : `${items.length} tasks`} in ${count === 1 ? 'one list' : `${count} lists`}. Those that hold up the most other work come first.`];
  for (const [kind, title] of Object.entries(KINDS)) {
    const group = items.filter(item => item.kind === kind), shown = limit > 0 ? group.slice(0, limit) : group;
    if (!group.length) continue;
    lines.push('', `## ${title} (${group.length})`, '');
    for (const item of shown) {
      const notes = [item.frees && `frees ${item.frees}${item.dirs.length ? `, also in ${item.dirs.join(', ')}` : ''}`, item.due && `due ${item.due}`].filter(Boolean);
      lines.push(`- ${item.dir} ${item.name ? `^${item.name}` : `line ${item.line}`}: ${item.title}${item.parent ? ` (part of “${item.parent}”)` : ''}${notes.length ? ` [${notes.join('; ')}]` : ''}`);
    }
    if (group.length > shown.length) lines.push(`- …and ${group.length - shown.length} more (--limit 0 shows all)`);
  }
  return lines.join('\n');
}

function report({ results }) {
  const lines = [];
  for (const result of results) {
    if (result.error) { lines.push(`${result.file}: error: ${result.error}`); continue; }
    for (const item of result.diagnostics) lines.push(`${result.file}:${item.line}: ${item.severity}: ${item.message}`);
    const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`, of = severity => result.diagnostics.filter(item => item.severity === severity).length;
    lines.push(`${result.file}: ${count(result.tasks, 'task')}, ${count(of('error'), 'error')}, ${count(of('warning'), 'warning')} (${result.format})`);
  }
  return lines.join('\n');
}

// realpath, because npm runs a package's command through a link to this file.
const invoked = file => { try { return realpathSync(file); } catch { return path.resolve(file); } };
if (process.argv[1] && invoked(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  try { process.exitCode = await main(process.argv.slice(2)); }
  catch (error) { console.error(error.message); process.exitCode = error instanceof UsageError || error.code?.startsWith('ERR_PARSE_ARGS') ? 2 : 1; }
}
