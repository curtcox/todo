import { detect, formatOf } from './formats/registry.js';
import { normalize } from './document.js';
import { parseDocument } from './pipeline.js';
// What the optional AI is told about todo documents, how its proposals are
// screened before review, and named checks for the evaluation suite
// (ai-suite.json). The model sees only the document and the request. No tools.
export const DESCRIBE = `A todo list. src is its text; todo.format names the text format ("auto" means detected). \
Keep the list's format and syntax; never switch formats unless asked. Preserve unrelated lines exactly. \
To change how it is shown, return "settings":{"todo":{…}} with all five fields, keeping the others as they are: \
format; layout: outline|board|agenda|calendar|gantt|graph|capabilities|workload|progress; show: all|todo|done; today: YYYY-MM-DD or null; weekStart: 0 or 1.
Dates are always YYYY-MM-DD. If todo.today is set, count from that day.
Tasklines: "- [ ] title fields"; [x] done, [/] in progress, [-] cancelled; indent two spaces for a part. Fields: ^name, after:name (waits for), \
after:name+2d, due:DATE, start:DATE, done:DATE, est:2h, every:1w, !high, #tag, who:person, needs:ability, gives:ability, ref:URL or ref:commit; quote values with spaces. \
Person: "- @name can:ability free:Mon-Fri/18:00-20:00 away:DATE..DATE". Picture: ![alt](https://…).
gfm (GitHub): "- [ ]"/"- [x]" with id:, after:, due: fields. obsidian: 📅 due, 🛫 start, ✅ done, ⏫ high, 🆔 id, ⛔ waits for ids.
todotxt: one task per line; "x DONE-DATE title" when done; (A) priority, +project @context due:DATE id:a after:a p:parent.
org: "* TODO title", then DEADLINE: <DATE Day>; :PROPERTIES: :ID: a :BLOCKER: ids(a) :END:. DONE headlines get CLOSED: [DATE Day].
taskpaper: "Project:", tab-indented "- task @due(DATE) @done(DATE) @id(a) @after(a)".
xit: "[ ] title -> DATE"; [x] done, [@] ongoing, [~] obsolete, [?] in question; "!" priority; #id=a #after=a #p=parent.
mermaid: gantt lines "title :done, id, START, END or 3d" or "after id"; an end date is the day after the last day.
ical: VTODO blocks with UID, DTSTAMP, SUMMARY, STATUS, DUE;VALUE=DATE:YYYYMMDD, RELATED-TO;RELTYPE=DEPENDS-ON:uid.
Pictures must be https URLs. Never add scripts, HTML or tracking links.`;

// Synchronous screening before review; normalize has already run. Refuses text
// that is plainly in another format than the one the document names.
export function validate(doc) {
  const found = detect(doc.src);
  return doc.todo.format === 'auto' || found === doc.todo.format || !['ical', 'mermaid'].includes(found);
}
const tasks = async doc => (await parseDocument(normalize(doc))).model.tasks;
const named = (list, title) => list.filter(task => task.title.toLowerCase().includes(title.toLowerCase()));
export const CHECKS = {
  // The text reads without errors or warnings.
  parses: async ({ document }) => (await parseDocument(normalize(document))).model.diagnostics.every(item => item.severity === 'info'),
  sameFormat: ({ base, document }) => formatOf(document.todo.format, document.src).id === formatOf(base.todo.format, base.src).id,
  // expected: { title, …fields }: exactly one task's title contains `title`, and it has those values.
  task: async ({ document, expected: { title, ...fields } }) => {
    const found = named(await tasks(document), title);
    return found.length === 1 && Object.entries(fields).every(([key, value]) => found[0][key] === value);
  },
  // expected: { title, on }: the first task waits for the second.
  waits: async ({ document, expected }) => {
    const list = await tasks(document), [task] = named(list, expected.title), [on] = named(list, expected.on);
    return Boolean(task && on && task.dependsOn.some(dep => dep.id === on.id));
  },
  // Every task but the one named is as it was.
  keepsOthers: async ({ base, document, expected }) => {
    const facts = task => JSON.stringify([task.title, task.status, task.due, task.start, task.done]), skip = String(expected?.except ?? '').toLowerCase();
    const after = (await tasks(document)).map(facts);
    return (await tasks(base)).filter(task => !skip || !task.title.toLowerCase().includes(skip)).every(task => after.includes(facts(task)));
  },
};
export const AI = { describe: DESCRIBE, paths: ['/src'], settingsKeys: ['todo'], output: 'edits', maxBytes: 256 * 1024, validate, checks: CHECKS };
