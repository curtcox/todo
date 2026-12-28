// Finds tasks whose state misleads, or whose words don't say what to do. Works on
// one list or several: lists are [{ dir, file, model, archived: Map(name → task) }],
// where dir is the repository's folder name. A list may also have ages: Map(line → days
// since that line last changed), from its history. Plain data in, plain data out.
// The rules are explained in docs/task-problems.md.
import { isFinished } from '../model/task.js';

// `wrong`: the state misleads whoever picks work. `unclear`: the words do.
export const RULES = {
  'upstream-done': 'wrong', decided: 'wrong', 'not-now': 'wrong', 'hidden-wait': 'wrong', 'parts-done': 'wrong', unclaimed: 'wrong', parked: 'wrong', 'no-list': 'wrong',
  damaged: 'unclear', 'vague-title': 'unclear', 'no-name': 'unclear', 'long-notes': 'unclear',
};
const STALE_DAYS = 7;
const REFS = /\^([A-Za-z][\w-]*)/g;
const refs = text => [...text.matchAll(REFS)].map(match => match[1]);
const sentences = text => text.split(/\n|(?<=[.;!?])\s+/).map(item => item.trim()).filter(Boolean);
const words = text => text.split(/\s+/).filter(Boolean).length;
const short = text => text.length > 90 ? `${text.slice(0, 87).trimEnd()}…` : text;

// A person's answer: “Curt chose …”, “Owner 2026-12-16 (asked in session): …”.
const VERB = 'chose|decided|approved|selected|kept|deferred|put off';
function answerOf(model) {
  const people = ['owner', 'director', ...model.people.map(person => person.key)].join('|');
  return new RegExp(String.raw`\b(?:${people})\b[^.\n]{0,40}\b(?:${VERB})\b|\b(?:${VERB}) by the owner\b|\bowner \d{4}-\d\d-\d\d[^:\n]{0,40}:|^decided\b`, 'i');
}
const NOT_NOW = /\b(?:for now|not now|not yet decided|deferred|declined for now|until later)\b/i;
// What a note says is still to do, so an answer above it isn't the whole story.
const LEFT = /(?:^|[\s*(])(?:left|remaining|still to (?:do|decide)|to decide|open questions?)\b[^\n]{0,30}?:|\bstill needs? to\b|\bstill to (?:do|decide)\b|\bafter it is live\b|\bopen questions?\b/im;
// Work that waits, said as an instruction. “It waits until …” inside a sentence is
// more often about the product than about the task.
const WAIT = /(?:^|: )(?:Waits?|wait) (?:for|on|until)\b(?! the owner\b)|\bonly once\b|\bis blocked (?:on|by)\b|\b[Ww]aits? (?:for|on) `?\^/;
// Text a shell ate from a double-quoted note: "$300/year" leaves "/year", "$0" leaves the shell's name.
const EATEN = /(?:^|[\s(])\/(?:year|month|week|day|\d+-day)\b|\b(?:zsh|bash) (?:chargebacks?|balance|deposit|charge|fee)|(?:^|[\s(:])\.\d\d (?!seconds?\b)[a-z]|\+ {2,}[a-z]/;
const VAGUE = /\(see notes\)|^(?:live checks?|owner's steps|the rest|follow[- ]?ups?|misc|cleanup|other)$/i;

// The folder a person's line says they are in: “DBA, in ../device-based-auth”.
export const folderOf = person => /\bin \.\.\/([\w.-]+)/.exec(person?.title ?? '')?.[1].replace(/\.$/, '') ?? null;

// The task in another list that an outside task stands for, or null: one it names that
// its own list does not have, in its assignee's folder. When it names several, an
// unfinished one, so it is not taken as finished before they all are.
export function upstreamOf(list, task, lists) {
  const own = new Set(list.model.tasks.map(item => item.key));
  for (const name of task.assignees) {
    const other = lists.find(item => item !== list && item.dir === folderOf(list.model.people.find(person => person.key === name)));
    if (!other) continue;
    // A copy often keeps the upstream task's name, so its own name is tried last.
    const find = key => other.model.tasks.find(item => item.key === key) ?? other.archived?.get(key);
    const named = refs(`${task.title}\n${task.notes}`).filter(key => !own.has(key) && find(key));
    const keys = named.length ? named : task.key && find(task.key) ? [task.key] : [];
    if (keys.length) { const key = keys.find(item => !isFinished(find(item))) ?? keys[0]; return { list: other, task: find(key), key }; }
  }
  return null;
}

export function audit(lists, { all = false } = {}) {
  const found = [];
  for (const list of lists) {
    const ANSWER = answerOf(list.model);
    const { tasks } = list.model, byId = new Map(tasks.map(task => [task.id, task])), byKey = new Map(tasks.filter(task => task.key).map(task => [task.key, task]));
    // Parts of different tasks may share a title (“iOS”), since the whole says which is meant.
    const titles = new Map(), titled = task => `${byId.get(task.parent)?.title ?? ''}\0${task.title}`;
    for (const task of tasks) if (!isFinished(task)) titles.set(titled(task), (titles.get(titled(task)) ?? 0) + 1);
    for (const task of tasks) {
      const say = (rule, message, extra = {}) => { if (all || RULES[rule] === 'wrong') found.push({ dir: list.dir, file: list.file, line: task.source?.line ?? null, name: task.key, title: task.title, rule, level: RULES[rule], message, ...extra }); };
      if (EATEN.test(task.notes)) say('damaged', `part of a note seems to be missing: “${short(sentences(task.notes).find(text => EATEN.test(text)) ?? '')}”. Put notes in single quotes, or the shell replaces $ and backquotes.`);
      if (isFinished(task)) continue;
      const parts = task.children.map(id => byId.get(id)), waiting = task.state === 'blocked' || task.state === 'later';

      const upstream = upstreamOf(list, task, lists);
      if (upstream && upstream.task.status === 'done') {
        say('upstream-done', `^${upstream.key} is finished in ${upstream.list.dir}${upstream.task.done ? ` (${upstream.task.done})` : ''}. Tick this, so what waits for it can go on.`, { upstream: { dir: upstream.list.dir, name: upstream.key, done: upstream.task.done } });
      }
      // An outside task that names a task this list lacks, but not where to look for it.
      const lost = !upstream && task.tags.includes('external') && refs(`${task.title}\n${task.notes}`).find(key => !byKey.has(key) && !list.archived?.has(key));
      // Someone with capabilities of their own works here, so has no list elsewhere.
      const nowhere = lost && task.assignees.find(name => { const person = list.model.people.find(item => item.key === name); return !folderOf(person) && !person?.can.length; });
      if (nowhere) say('no-list', `names ^${lost}, but nothing says where @${nowhere}’s list is. Declare it: “- @${nowhere} What it is, in ../folder”.`);
      const answered = sentences(task.notes).find(line => ANSWER.test(line)), later = task.notes.split('\n').find(line => NOT_NOW.test(line) && ANSWER.test(line));
      if (later && !waiting) say('not-now', `was put off: “${short(later)}”. Give it a start: date, or after: what it waits for.`);
      else if (answered && task.needs.includes('decide') && !waiting && !LEFT.test(task.notes)) say('decided', `has an answer: “${short(answered)}”. Tick it, or add a note with “Left:” and what is still to decide.`);
      if (!waiting && !later && task.state !== 'later') {
        const line = sentences(task.notes).find(item => WAIT.test(item));
        const known = line && refs(line).map(key => byKey.get(key)).find(item => item && !isFinished(item) && item.id !== task.id);
        const settled = line && refs(line).length > 0 && !known && refs(line).every(key => byKey.has(key) || list.archived?.has(key));
        if (line && !settled && !upstream) say('hidden-wait', `waits only in its notes: “${short(line)}”. ${known ? `Add after:${known.key}.` : 'Add after:, start:, or an #external task to wait for.'}`);
      }
      // An outside part is something to wait for: once it is done, the work itself can start.
      if (parts.some(part => !part.tags.includes('external')) && parts.every(isFinished) && !waiting && !LEFT.test(task.notes)) say('parts-done', 'all its parts are finished. Tick it, or add a part for what is left.');
      if (task.status === 'active' && !parts.length && !task.assignees.length) say('unclaimed', 'is in progress, but nobody has it. Release it, or say who does.');
      else if (task.status === 'active' && !parts.length) {
        const age = list.ages?.get(task.source?.line) ?? null, stopped = LEFT.test(task.notes);
        if (age !== null && age >= STALE_DAYS) say('parked', `has been in progress for ${age} days${stopped ? ', and its notes say what is left' : ''}. If nobody is on it now, release it.`);
        else if (age === null && stopped) say('parked', 'is in progress, but its notes say what is left, as if work had stopped. If nobody is on it now, release it.');
      }

      if (VAGUE.test(task.title)) say('vague-title', 'its title says nothing by itself. Say what to do, and to what.');
      else if (titles.get(titled(task)) > 1) say('vague-title', `${titles.get(titled(task))} open tasks have this title. Say in each what sets it apart.`);
      if (!task.key && !parts.length) say('no-name', 'has no ^name, so nothing can refer to it.');
      if (words(task.notes) > 150) say('long-notes', `its notes have ${words(task.notes)} words. Keep what is left; move evidence elsewhere.`);
    }
  }
  return found;
}
