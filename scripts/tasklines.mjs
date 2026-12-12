// Command-line tools for task lists kept in repositories. See docs/agent-tracking.md.
// Each reads files as Todo does, through src/pipeline.js. FILE defaults to TASKS.md.
//   check [--strict] FILE…   problems as FILE:LINE: severity: message; exits 1 on an
//                            error, or a warning with --strict
//   next [--who name] [--can a,b] [--limit n] FILE
//                            tasks that can be worked on now, best first
//   show REF FILE            one task: its state, what holds it up, what it holds up.
//                            REF is a task's name (^id) or a line number
// All take --json, --format id and --today YYYY-MM-DD. Bad arguments exit 2.
import fs from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { buildModel } from '../src/pipeline.js';
import { normalize } from '../src/document.js';
import { FORMAT_IDS } from '../src/formats/registry.js';
import { isDate, localToday } from '../src/model/dates.js';

const USAGE = `Usage: node scripts/tasklines.mjs <command> [options] [FILE]
  check [--strict] FILE…                          report problems
  next [--who name] [--can a,b] [--limit n] FILE  what can be worked on now
  show REF FILE                                   one task, by ^name or line number
Options for all: --json, --format id, --today YYYY-MM-DD. FILE defaults to TASKS.md.`;
const RANK = { error: 2, warning: 1, info: 0 };
class UsageError extends Error {}

// Markdown files are read as Tasklines, since any Markdown checklist is one; others are detected.
const formatFor = (file, format) => format ?? (/\.(?:md|markdown)$/i.test(file) ? 'tasklines' : 'auto');

async function load(file, { format, today = localToday() } = {}) {
  let src;
  try { src = await fs.readFile(file, 'utf8'); }
  catch (error) { return { file, error: error.code === 'ENOENT' ? 'No such file.' : error.message }; }
  const model = await buildModel(normalize({ src, todo: { format: formatFor(file, format), today } }), { today });
  return { file, model };
}
const failing = (model, strict) => model.diagnostics.filter(item => RANK[item.severity] >= (strict ? 1 : 2));

export async function check(files, { strict = false, ...options } = {}) {
  const results = [];
  for (const file of files) {
    const { error, model } = await load(file, options);
    if (error) { results.push({ file, error }); continue; }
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

// Ready and in-progress tasks with no open parts, those in progress first, then by
// priority, due date and order in the file. With `who`, only that person's tasks and
// unassigned ones they can do: they can every need that no finished task provides.
export function nextTasks(model, { who = null, can = null, limit = 10 } = {}) {
  const byId = new Map(model.tasks.map(task => [task.id, task]));
  const given = new Set(model.tasks.filter(task => task.state === 'done').flatMap(task => task.gives));
  const person = who && model.people.find(item => item.key === who);
  const skills = can ?? person?.can ?? null;
  const open = task => task.children.some(id => !['done', 'cancelled'].includes(byId.get(id).state));
  const mine = task => !who || task.assignees.includes(who) || (!task.assignees.length && (!skills || task.needs.every(need => skills.includes(need) || given.has(need))));
  const list = model.tasks.filter(task => (task.state === 'ready' || task.state === 'active') && !open(task) && mine(task))
    .map((task, order) => ({ task, order }))
    .sort((a, b) => (a.task.state === 'active' ? 0 : 1) - (b.task.state === 'active' ? 0 : 1) || priorityRank(a.task.priority) - priorityRank(b.task.priority)
      || (a.task.due ?? '9999').localeCompare(b.task.due ?? '9999') || a.order - b.order)
    .map(({ task }) => task);
  return limit > 0 ? list.slice(0, limit) : list;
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
    estimate: task.estimate, tags: task.tags, section: model.sections[task.section]?.title ?? null, parent: ref(byId.get(task.parent)) };
}
const ref = task => task ? { name: task.key, line: task.source?.line ?? null, title: task.title, state: task.state } : null;
function line(file, item) {
  const fields = [item.name && `^${item.name}`, item.who.length && `who:${item.who.join(',')}`, item.needs.length && `needs:${item.needs.map(quoted).join(',')}`,
    item.due && `due:${item.due}`, item.estimate !== null && `est:${hours(item.estimate)}`, item.priority && (['high', 'low'].includes(item.priority) ? `!${item.priority}` : `priority:${item.priority}`), item.overdue && '(overdue)',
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
  const list = (title, items) => { if (items.length) out.push(`${title}:`, ...items.map(item => `  - ${item}`)); };
  list('Held up because it', detail.blockers.map(item => item.reason));
  list('Parts', detail.parts.map(named));
  list('Holds up', detail.holdsUp.map(named));
  list('Problems', detail.diagnostics.map(item => `${item.severity}: ${item.message}`));
  if (detail.notes) out.push('Notes:', ...detail.notes.split('\n').map(text => `  ${text}`));
  return out.join('\n');
}

const list = text => text.split(',').map(item => item.trim().toLowerCase()).filter(Boolean);
async function main(argv) {
  const { values, positionals } = parseArgs({ args: argv, allowPositionals: true, options: {
    strict: { type: 'boolean' }, json: { type: 'boolean' }, format: { type: 'string' }, today: { type: 'string' },
    who: { type: 'string' }, can: { type: 'string' }, limit: { type: 'string' }, help: { type: 'boolean', short: 'h' },
  } });
  if (values.help) { console.log(USAGE); return 0; }
  const [command, ...rest] = positionals;
  if (values.format && !FORMAT_IDS.includes(values.format)) throw new UsageError(`Unknown format “${values.format}”. Use one of: ${FORMAT_IDS.join(', ')}.`);
  if (values.today && !isDate(values.today)) throw new UsageError('Today must be a YYYY-MM-DD date.');
  if (values.limit && !/^\d+$/.test(values.limit)) throw new UsageError('The limit must be a whole number; 0 means no limit.');
  const options = { format: values.format, today: values.today ?? localToday() }, print = (json, text) => console.log(values.json ? JSON.stringify(json, null, 2) : text);

  if (command === 'check') {
    const outcome = await check(rest.length ? rest : ['TASKS.md'], { strict: values.strict, ...options });
    print(outcome, report(outcome));
    return outcome.ok ? 0 : 1;
  }
  if (command !== 'next' && command !== 'show') throw new UsageError(USAGE);
  const [target, file = 'TASKS.md', extra] = command === 'show' ? rest : [null, ...rest];
  if (command === 'show' && !target) throw new UsageError('Say which task to show: its ^name or a line number.');
  if (extra !== undefined) throw new UsageError(`${command} reads one file.`);
  const { error, model } = await load(file, options);
  if (error) { console.error(`${file}: error: ${error}`); return 1; }
  const errors = failing(model, false).length;
  if (errors) console.error(`${file}: ${errors === 1 ? 'one error' : `${errors} errors`}; run check. Results may be wrong.`);

  if (command === 'next') {
    const who = values.who?.replace(/^@/, '') ?? null;
    const tasks = nextTasks(model, { who, can: values.can ? list(values.can) : null, limit: Number(values.limit ?? 10) }).map(task => summary(model, task));
    print({ file, today: options.today, who, tasks }, tasks.length ? tasks.map(item => line(file, item)).join('\n') : `${file}: nothing can be worked on now${who ? ` by ${who}` : ''}.`);
    return 0;
  }
  const task = findTask(model, target);
  if (!task) { console.error(`${file}: no task ${/^\d+$/.test(target) ? `on line ${target}` : `is named “${target.replace(/^\^/, '')}”`}.`); return 1; }
  const detail = explain(model, task);
  print({ file, today: options.today, task: detail }, describe(file, detail));
  return 0;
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

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { process.exitCode = await main(process.argv.slice(2)); }
  catch (error) { console.error(error.message); process.exitCode = error instanceof UsageError || error.code?.startsWith('ERR_PARSE_ARGS') ? 2 : 1; }
}
