// Command-line tools for task lists kept in repositories. See docs/agent-tracking.md.
//   node scripts/tasklines.mjs check [--strict] [--json] [--format id] [--today YYYY-MM-DD] FILE…
// Reads each file as Todo does, and prints its problems as FILE:LINE: severity: message.
// Exits 1 if any file has an error, or a warning with --strict; information never fails.
import fs from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { buildModel } from '../src/pipeline.js';
import { normalize } from '../src/document.js';
import { FORMAT_IDS } from '../src/formats/registry.js';
import { localToday } from '../src/model/dates.js';

const USAGE = 'Usage: node scripts/tasklines.mjs check [--strict] [--json] [--format id] [--today YYYY-MM-DD] FILE…';
const RANK = { error: 2, warning: 1, info: 0 };

// Markdown files are read as Tasklines, since any Markdown checklist is one; others are detected.
const formatFor = (file, format) => format ?? (/\.(?:md|markdown)$/i.test(file) ? 'tasklines' : 'auto');

export async function check(files, { strict = false, format, today = localToday() } = {}) {
  const results = [];
  for (const file of files) {
    let src;
    try { src = await fs.readFile(file, 'utf8'); }
    catch (error) { results.push({ file, error: error.code === 'ENOENT' ? 'No such file.' : error.message }); continue; }
    const model = await buildModel(normalize({ src, todo: { format: formatFor(file, format), today } }), { today });
    const diagnostics = model.diagnostics.toSorted((a, b) => a.line - b.line || RANK[b.severity] - RANK[a.severity]);
    results.push({ file, format: model.format, tasks: model.tasks.length, people: model.people.length, diagnostics });
  }
  const failed = results.some(result => result.error || result.diagnostics.some(item => RANK[item.severity] >= (strict ? 1 : 2)));
  return { ok: !failed, results };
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

async function main(argv) {
  const { values, positionals } = parseArgs({ args: argv, allowPositionals: true, options: {
    strict: { type: 'boolean' }, json: { type: 'boolean' }, format: { type: 'string' }, today: { type: 'string' }, help: { type: 'boolean', short: 'h' },
  } });
  const [command, ...files] = positionals;
  if (values.help) { console.log(USAGE); return 0; }
  if (command !== 'check' || !files.length) { console.error(USAGE); return 2; }
  if (values.format && !FORMAT_IDS.includes(values.format)) { console.error(`Unknown format “${values.format}”. Use one of: ${FORMAT_IDS.join(', ')}.`); return 2; }
  const outcome = await check(files, { strict: values.strict, format: values.format, today: values.today ?? localToday() });
  console.log(values.json ? JSON.stringify(outcome, null, 2) : report(outcome));
  return outcome.ok ? 0 : 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { process.exitCode = await main(process.argv.slice(2)); }
  catch (error) { console.error(error.message); process.exitCode = 2; }
}
