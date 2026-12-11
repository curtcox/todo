// Copies pinned browser libraries from node_modules into vendor/<name>@<version>/
// with their licenses, and records SHA-256 hashes in vendor/libraries.json.
// `--check` verifies the vendored bytes against the record and against node_modules.
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
const root = path.resolve(new URL('..', import.meta.url).pathname);
const readPackage = async name => JSON.parse(await fs.readFile(path.join(root, 'node_modules', name, 'package.json'), 'utf8'));
// Ace in strict-CSP mode: the script, the search box it loads on demand, and the
// stylesheets (with the images they reference) that it would otherwise inject.
const ACE = 'ace-builds', aceDir = path.join(root, 'node_modules', ACE);
const aceFiles = { 'ace.js': 'src-min-noconflict/ace.js', 'ext-searchbox.js': 'src-min-noconflict/ext-searchbox.js', LICENSE: 'LICENSE' };
for (const css of ['css/ace.css', 'css/theme/textmate.css', 'css/theme/tomorrow_night.css']) {
  aceFiles[css] = css;
  for (const [, ref] of (await fs.readFile(path.join(aceDir, css), 'utf8')).matchAll(/url\("([^"]+)"\)/g)) { const file = path.posix.join(path.posix.dirname(css), ref); aceFiles[file] = file; }
}
export const LIBRARIES = [
  { name: ACE, directory: 'ace', files: aceFiles, license: 'BSD-3-Clause', source: 'https://github.com/ajaxorg/ace-builds' },
];
const sha256 = data => createHash('sha256').update(data).digest('hex');

async function contents(library) {
  const pkg = await readPackage(library.name), files = {};
  for (const [target, from] of Object.entries(library.files)) files[target] = await fs.readFile(path.join(root, 'node_modules', library.name, from));
  return { version: pkg.version, files };
}

const check = process.argv.includes('--check'), record = { libraries: {} }, problems = [];
for (const library of LIBRARIES) {
  const { version, files } = await contents(library);
  const dir = `vendor/${library.directory ?? library.name}@${version}`, entry = { version, license: library.license, source: library.source, directory: dir, files: {} };
  if (!check) await fs.mkdir(path.join(root, dir), { recursive: true });
  for (const [target, data] of Object.entries(files)) {
    entry.files[target] = sha256(data);
    if (check) {
      const vendored = await fs.readFile(path.join(root, dir, target)).catch(() => null);
      if (!vendored || sha256(vendored) !== entry.files[target]) problems.push(`${dir}/${target} differs from what node_modules builds`);
    } else { await fs.mkdir(path.dirname(path.join(root, dir, target)), { recursive: true }); await fs.writeFile(path.join(root, dir, target), data); }
  }
  record.libraries[library.name] = entry;
}
const recordFile = path.join(root, 'vendor/libraries.json'), text = JSON.stringify(record, null, 2) + '\n';
if (check) { if ((await fs.readFile(recordFile, 'utf8').catch(() => '')) !== text) problems.push('vendor/libraries.json is stale; run node scripts/vendor-libraries.mjs'); }
else await fs.writeFile(recordFile, text);
if (problems.length) { console.error(problems.join('\n')); process.exitCode = 1; } else console.log(check ? 'Vendored libraries match their pins.' : `Vendored ${LIBRARIES.length} librar${LIBRARIES.length === 1 ? 'y' : 'ies'}.`);
