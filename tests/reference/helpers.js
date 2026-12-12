import { execFileSync, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { buildModel } from '../../src/pipeline.js';
import { normalize } from '../../src/document.js';
import { examples } from '../../src/examples.js';
// Runs the reference readers beside this file. Each test is skipped, with a reason,
// when its tool cannot be run. The Python tools come through uv, pinned; Mermaid is
// found as an installed package (npm install --no-save mermaid@11.17.2) or MERMAID_JS.
const here = name => new URL(name, import.meta.url).pathname;
export const PINS = { topydo: 'topydo==0.16', icalendar: 'icalendar==7.3.3', cmarkgfm: 'cmarkgfm==2025.10.22' };
export const TODAY = '2027-03-05';
// With REFERENCE_TOOLS=required, as in CI, a missing tool fails instead of skipping.
const required = process.env.REFERENCE_TOOLS === 'required';
const missing = reason => { if (required) throw new Error(`${reason}, and REFERENCE_TOOLS=required`); return { missing: reason }; };
const noUv = spawnSync('uv', ['--version']).error ? 'uv is not installed' : false;
export function python(pin) {
  if (noUv) return missing(noUv);
  const probe = spawnSync('uv', ['run', '--quiet', '--no-project', '--with', pin, 'python', '-I', '-c', 'pass'], { encoding: 'utf8' });
  if (probe.status !== 0) return missing(`uv could not get ${pin}: ${probe.stderr.trim().split('\n').at(-1)}`);
  return { read: (script, src) => JSON.parse(execFileSync('uv', ['run', '--quiet', '--no-project', '--with', pin, 'python', '-I', here(script)], { input: src, encoding: 'utf8' })) };
}
export function mermaid() {
  let dist = process.env.MERMAID_JS;
  if (!dist) try { dist = createRequire(import.meta.url).resolve('mermaid/dist/mermaid.min.js'); } catch { /* not installed */ }
  if (!dist || !fs.existsSync(dist)) return missing('Mermaid is not installed (npm install --no-save mermaid@11.17.2, or set MERMAID_JS)');
  return { read: src => JSON.parse(execFileSync(process.execPath, [here('mermaid-read.mjs'), dist], { input: src, encoding: 'utf8' })) };
}
export const ours = async (src, format) => (await buildModel(normalize({ src, todo: { format } }), { today: TODAY })).tasks;
export const examplesOf = format => examples.filter(item => item.id.startsWith(`${format}-`)).map(item => item.document.src);
