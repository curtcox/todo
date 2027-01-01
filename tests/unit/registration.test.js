import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { FORMATS, detect } from '../../src/formats/registry.js';
import { loadParser } from '../../src/formats/parsers.js';
import { EDITORS, EDIT_KINDS } from '../../src/formats/editors.js';
import { WRITERS } from '../../src/convert/index.js';
import { RULES } from '../../src/editor/modes.js';
import { RENDERERS } from '../../src/render/view.js';
import { LAYOUTS, SHOW } from '../../src/document.js';
import { LAYOUT_LABELS } from '../../src/model/layouts.js';
import { KINDS } from '../../src/edit/kinds.js';
import { WORD_FIELDS } from '../../src/formats/fields.js';
import { DESCRIBE } from '../../src/ai-type.js';
import { STATES, STATUSES } from '../../src/model/states.js';
import { examples } from '../../src/examples.js';
import { buildModel, parseDocument } from '../../src/pipeline.js';

// A format, view, edit or state is listed in several places. Leaving one out
// shows here, and not as a view or a format that fails when somebody opens it.
const read = name => fs.readFile(new URL(`../../${name}`, import.meta.url), 'utf8');
const sorted = list => [...list].sort(), formats = sorted(FORMATS.map(format => format.id));
const options = (html, id) => [...html.match(new RegExp(`<select id="${id}">([\\s\\S]*?)</select>`))[1].matchAll(/value="([^"]+)"/g)].map(([, value]) => value);

test('every format has an editor, edit kinds, a writer, highlighting and a parser', async () => {
  for (const [name, table] of Object.entries({ EDITORS, EDIT_KINDS, WRITERS, RULES })) assert.deepEqual(sorted(Object.keys(table)), formats, name);
  for (const id of formats) assert.equal(typeof await loadParser(id), 'function', id);
});
test('every format has a guide, and an example that is read as that format', async () => {
  const guides = (await fs.readdir(new URL('../../docs/formats/', import.meta.url))).filter(name => name !== 'README.md').map(name => name.replace(/\.md$/, ''));
  assert.deepEqual(sorted(guides), formats);
  const index = await read('docs/formats/README.md');
  for (const id of formats) assert.ok(index.includes(`(${id}.md)`), `docs/formats/README.md links to ${id}`);
  const used = new Set();
  for (const { document } of examples) used.add((await parseDocument(document)).format);
  assert.deepEqual(sorted(used), formats);
});
test('every view has a renderer, a menu option and an example', async () => {
  const html = await read('index.html');
  assert.deepEqual(sorted(Object.keys(RENDERERS)), sorted(LAYOUTS));
  assert.deepEqual(options(html, 'layout'), [], 'the View menu is built from LAYOUT_LABELS');
  assert.ok(Object.values(LAYOUT_LABELS).every(Boolean));
  assert.deepEqual(options(html, 'show'), [...SHOW]);
  assert.deepEqual(sorted(new Set(examples.map(({ document }) => document.todo.layout))), sorted(LAYOUTS));
});
test('every kind of edit a format offers is made by its editor', async () => {
  const offered = new Set();
  for (const kinds of Object.values(EDIT_KINDS)) for (const kind of kinds) {
    const [name, status] = kind.split(':');
    offered.add(name);
    assert.ok(Object.hasOwn(KINDS, name), `src/edit/kinds.js describes ${name}`);
    if (status) assert.ok(STATUSES[status], `${kind} is a status`);
  }
  assert.deepEqual(sorted(offered), sorted(Object.keys(KINDS)), 'every kind is offered by some format');
});
test('every field is found, colored and told to the AI', () => {
  const rules = RULES.tasklines.start.map(({ regex }) => regex);
  for (const key of WORD_FIELDS) {
    assert.equal(detect(`- [ ] A ${key}:x`), 'tasklines', key);
    assert.ok(rules.some(regex => regex && new RegExp(regex).exec(` ${key}:x`)?.[2] === `${key}:x`), `${key} is colored`);
    assert.ok(DESCRIBE.includes(` ${key}:`), `${key} is described`);
  }
  for (const layout of LAYOUTS) assert.ok(DESCRIBE.includes(layout), layout);
});
test('every state has its words, and the examples use no other', async () => {
  for (const [name, state] of Object.entries(STATES)) assert.ok(state.label && state.word, name);
  for (const [name, status] of Object.entries(STATUSES)) assert.ok(status.word && status.became, name);
  for (const { id, document } of examples) for (const task of (await buildModel(document, { today: '2027-03-05' })).tasks) {
    assert.ok(STATUSES[task.status], `${id}: ${task.status}`);
    assert.ok(STATES[task.state], `${id}: ${task.state}`);
  }
});
