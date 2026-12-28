# Tracking agent development work in Tasklines: an evaluation

This evaluates keeping [Tasklines](formats/tasklines.md) files in repositories to
track and manage development work done by coding agents such as Claude Code,
across one or more repositories and the external services they depend on. It
says how such files are best used today, where the format and tools fall short,
and which additions look worth making.

Nothing here changes the format. Proposals are marked as such. Five of the
recommendations are built: the near-miss warnings, the `check` command, the
`next` and `show` queries, verified edit commands, and a `link` command that
opens a list in the app. This repository tracks
its own work this way: [TASKS.md](../TASKS.md), the Work tracking section of
[AGENTS.md](../AGENTS.md), and the hooks in `.claude/settings.json`.

## Verdict

**Worth doing, with a small checker first.** Tasklines already covers most of
what a repository's work list needs: it is plain Markdown that diffs and
reviews well, it reads on GitHub, it names tasks so others can wait on them, and
it states *why* a task is blocked: an unfinished dependency or a missing
capability. Capabilities turn out to be a good way to say what an external
service must provide before work can go on.

Two things stopped it being reliable for agents:

1. **A typo was silent and spread.** Fields are read from the right, so one
   misspelled field ended the fields and turned everything to its left into
   title text, without a warning (see [Failure modes](#failure-modes)).
   *Fixed:* near-miss and hidden fields now warn.
2. **Only the browser app read the model.** An agent had to read the file by
   eye and could not check its own edits. *Fixed:* `check` validates a file,
   `next` says what can be worked on, `show` explains one task, and `start`,
   `done`, `cancel`, `release`, `note` and `add` make edits that are read back
   before they are written, and `archive` moves finished tasks out the same way.

Both were cheap because the pipeline is DOM-free and runs in Node.
Cross-repository references are worth adding only once several repositories
are really tracked this way.

| Approach | Worth it? | Cost |
| --- | --- | --- |
| Conventions and an agent protocol in `AGENTS.md` | Yes; **adopted here** | None |
| `check` command, run by CI and by agent hooks | Yes; **built** | Small |
| Warn on near-miss and swallowed fields, in the parser | Yes; **built** | Small |
| `next` / `show` queries with JSON output | Yes; **built** | Small |
| Verified edit commands (`start`, `done`, `note`, `add`) | Yes; **built** | Medium |
| External prerequisites as capabilities of resources | Yes, as a convention | None |
| A `ref:` field for issue, PR and commit links | Probably | Small |
| Qualified cross-file references and a workspace view | Later, if needed | Medium |
| An MCP server | Only if a non-shell client needs it | Medium |
| Two-way sync with an issue tracker | No | Large |
| Times, leases, locks or scheduling in the format | No | — |

## What agent work needs from a tracker

Coding agents differ from people in ways that change what a work list is for:

- **They forget between sessions.** The list is the memory: what was decided,
  what was tried, where work stopped. Session checklists (Claude Code's own todo
  tool) vanish when the session ends.
- **They run in parallel.** Two sessions, worktrees or machines may pick the same
  task, or edit the same file at once.
- **They read literally.** A format with silent fallbacks is risky: the agent
  believes what it wrote.
- **They are cheap to ask and expensive to re-read.** A query that answers "what
  can I do next?" costs far less than reading a long file every session.
- **Their work needs checking.** "Done" should point at evidence: a commit, a
  passing test, a merged pull request.
- **Some steps are not theirs.** Creating a token, approving a deploy, paying for
  a service or merging to a protected branch are for a person.

## How Tasklines fits today

| Need | Tasklines today | Gap |
| --- | --- | --- |
| Durable, reviewable record | Markdown in git; every change is a diff | None |
| Readable without tools | Renders on GitHub and in Obsidian | `[/]` and `[-]` show as text there |
| Order of work | `^id`, `after:`, lags; cycles are errors | Only within one file |
| Why something is blocked | Dependencies and capability gaps, both reported | Not visible outside the app |
| Who is doing it | `who:` and `- @name` lines | Nothing says *since when* (git does) |
| Breaking work down | Indented parts with roll-up | None |
| Notes and handoff | Indented notes under a task | No structure; easy to let grow |
| Evidence of completion | `done:` date | No link to commit or PR, except in notes |
| External prerequisites | `needs:` with no provider blocks the task | Not named as such; see below |
| Estimates and load | `est:`, `free:`, workload checks | `free:` and `away:` mean little for agents |
| Machine access | Browser app; DOM-free parser in `src/` | No command line, no JSON output |
| Safe edits | Quick edits re-read and refuse side effects | Only in the browser, and only tick and due |

## Failure modes

These were checked against the parser as it was when this was written. The
first two now warn (see [Tools and enhancements](#tools-and-enhancements)).

**A misspelled field swallows the fields before it.** In

```markdown
- [ ] Publish ^pub afer:cli needs:deploy
```

`needs:deploy` is read, then `afer:cli` is not a field, so reading stops. The
title becomes *Publish ^pub afer:cli*: the task loses its name and its
dependency, and anything that waits on `pub` now gets a dangling-name warning
on another line. There was no warning on this line itself. Per the guide, unknown
words such as `color:red` "are just text", which is right for prose and wrong
for an agent that meant a field.

**A bad value does the same, with a warning that understates it.** In
`- [ ] Tidy after:cli due:2026-13-01`, the bad date is reported, but `after:cli`
also becomes title text, and that was not reported. The task shows as *ready*
when it was meant to wait.

**Cross-file references dangle.** `after:other-repo-task` gives "No task is
named …" and the dependency is ignored, so the task may show as ready.

**Concurrent edits conflict.** Two agents ticking neighbouring lines, or one
re-wrapping a paragraph, produce git conflicts. Most are trivial, but a careless
resolution can duplicate or drop a task. A `merge=union` git attribute would
silently duplicate lines and should not be used.

**Done is not verified.** An agent can tick a box whose work never landed, and
nothing notices.

## Recommended use

### One repository

Keep one file at the root, `TASKS.md`, and point to it from `AGENTS.md`. Name
every task that anything might wait on. Declare who does the work, including
agents, and what each can do, so capability gaps show up.

```markdown
# Todo: work

- @curt can:review,release,secrets,billing
- @claude can:js,tests,docs
- @github-pages can:hosting
- @hashbin can:"short links"

## Command-line tools

- [x] Run the pipeline in Node ^node done:2026-12-11
- [/] Add a check command ^check after:node who:claude est:3h #cli
  - [x] Exit non-zero on errors done:2026-12-11
  - [ ] Warn on near-miss fields
  Started in session claude-2026-12-11. Parser change in src/formats/fields.js.
- [ ] Add next and show ^next after:check who:claude est:2h #cli
- [ ] Publish to npm ^npm after:check,next needs:"npm token" who:curt
  Needs an npm account and token; nobody has one yet.
```

*Publish to npm* is blocked twice: by unfinished tasks, and because nobody has
the capability `npm token`. That second reason is the useful one: it is a
prerequisite outside the repository, and it is reported until someone provides
it.

### Policies

These need no code. They belong in the project's `AGENTS.md`.

- **One task per line, fields at the end.** Never re-wrap task lines. Put long
  text in notes.
- **Names are permanent.** Never rename or reuse a `^id`. Give one to every task
  with dependents and to every task an agent works on, so commits and notes can
  cite it.
- **Claim before working.** `start REF --who claude` (which sets `[/]` and
  `who:`), and commit that alone, before the work, so other sessions see the
  claim when they pull. A claim is the commit; `git log -L` or `git blame` gives
  its age. Release a claim you abandon, saying why:
  `release REF --who claude --note "…"`.
- **Tick only with evidence.** `done REF --note "Merged in 37f4732"` in the
  same commit as the work. Work that is merged elsewhere, or deployed, is ticked
  only once it is.
- **Edit through the commands** where they can make the change, rather than by
  hand: they are read back and refused if anything else would change.
- **Agents do not tick a person's tasks.** Tasks needing secrets, payment,
  approval or production access are `who:` a person. An agent may add notes to
  them.
- **Notes are for the next session.** Two or three lines: what changed, what is
  left, what was surprising. Detailed reasoning goes in commits or pull requests.
- **Cancel, don't delete.** Use `[-]` with a note, so dependents still resolve
  and the history reads.
- **Archive with the command, never by hand.** `archive` moves finished tasks,
  with their parts and notes, to `TASKS-done.md`, and refuses any that a task
  left behind still names, so the list keeps checking clean on its own. Archive
  when the list grows long to read, not as part of finishing a task: a finished
  task is the evidence for a while. `--before` keeps recent work in view.
- **Session-level steps stay in the session.** Claude Code's own todo list is for
  the steps of one turn. `TASKS.md` is for work that outlives a session. Copying
  every step into it makes noisy diffs and conflicts.
- **No secrets, ever.** Not in titles, notes or image URLs. Name the capability
  (`needs:"npm token"`), not the value.

### A session protocol for agents

1. Pull, then list what you can work on: `next --who claude`. Use `show` on
   a task before starting it.
2. Claim one with `start REF --who claude`, and commit the claim.
3. Work. Record in notes only what the next session needs: `note REF '…'`.
4. Tick with evidence (`done REF --note '…'`), or release with a note
   (`release REF --who claude --note "…"`). Commit with the task's `^id` in the
   message.
5. If you find new work, `add` it, with `after:` or `needs:` if it waits on
   something; it gets a name. Don't start it in the same session unless asked.

### Several repositories

Three shapes, from simplest:

| Shape | How | Good for | Weakness |
| --- | --- | --- | --- |
| **One hub** | All tasks in one `TASKS.md` in a coordination repository; tasks say which repository with a tag such as `#api` | A few small repositories, one owner | Agents must clone the hub too; every repository's work conflicts in one file |
| **Per repository, joined by capabilities** | Each repository has its own `TASKS.md`. A task that delivers something others need `gives:` it; a dependent repository declares a resource that `can:` it once it exists | Loosely coupled repositories | The bridge is updated by hand |
| **Per repository, joined by name** (proposed) | `after:api.schema`, resolved through a workspace file listing the repositories | Tightly coupled work | Needs the enhancement below |

The second needs nothing new. In the *web* repository:

```markdown
- @claude can:js
- @api-repo The API repository can:"schema v1"

- [ ] Use the new schema needs:"schema v2" who:claude
```

The task is blocked, and `check` says why: nobody provides `schema v2`. When
the API repository's task that `gives:"schema v2"` is done, adding
`"schema v2"` to the resource's `can:` unblocks it. The step
that edits the other repository's file is the step most likely to be
forgotten; a `check --workspace` (below) could flag it.

### External services

Treat each service as a resource, and what it must provide as capabilities:

```markdown
- @curt can:secrets
- @npm can:"package name"
- @github can:"actions minutes",pages
- @staging can:https

- [ ] Deploy to staging needs:"db migrated" who:curt #external
- [ ] Rotate the HashBin client secret needs:secrets who:curt #external every:1y
```

- A capability that a service *does not yet* provide is simply absent; the
  task is blocked until someone adds it. That makes a service's setup state
  visible in the Capabilities view and in `check`.
- Tag tasks with outside effects (`#external`) so an agent's protocol can treat
  them differently: prepare, never perform, unless told to.
- Under `check --strict`, a need that nobody provides is a warning, so a
  strict check fails for as long as a service is not set up. When the wait is
  expected, make it a task of its own, assigned to the outside party and
  tagged `#external`, and have the work wait on it with `after:`. The list
  stays clean, and the wait still shows as blocked work:

  ```markdown
  - [ ] Fragment Kit supports capability manifests ^kit-manifests who:fragment-kit #external
  - [ ] Serve a capability manifest ^manifest after:kit-manifests needs:js
  ```

  Keep bare `needs:` for gaps that should fail the check until someone fixes
  them.
- Put dashboards and consoles in notes as links. They are not fetched.
- `every:` marks recurring chores such as rotation and renewals. Nothing fires,
  but `next` lists a finished repeating task again once its interval has passed
  since its `done:` date (see [`next`](#3-next-and-show-with-json)).

## Tools and enhancements

In the order worth building. The first four are built.

### 1. A `check` command

*Built.* [`scripts/tasklines.mjs`](../scripts/tasklines.mjs) reads each file as
the app does, through `src/pipeline.js`, and prints its problems one per line,
in the `FILE:LINE: severity: message` form editors and agents can follow:

```sh
node scripts/tasklines.mjs check TASKS.md
```

```text
TASKS.md:6: warning: “afer:cli” is not a field. Did you mean “after:cli”?
TASKS.md:6: warning: “^pub” is read as text, because fields stop at “afer:cli”.
TASKS.md: 3 tasks, 0 errors, 2 warnings (tasklines)
```

| Option | Meaning |
| --- | --- |
| `--strict` | Fail on warnings too, not only errors. Information never fails |
| `--json` | Print `{ ok, results: [{ file, format, tasks, people, diagnostics }] }` |
| `--format id` | Read as this format. Markdown files default to Tasklines, others to Auto |
| `--today YYYY-MM-DD` | The date to check against; the local date by default |

It exits 0 when clean, 1 when a file fails, and 2 for bad arguments. It needs
Node 22.12 and nothing else.

#### In another repository

The command line lives here, sharing `src/` with the app, so it reports what the
app reports. Other repositories install it from GitHub as `tasklines`, pinned to a
release tag such as `v0.1.0` (or a commit), so an update is a change they choose:

```sh
npm install --save-dev github:curtcox/todo#v0.1.0
npx tasklines next --who claude
```

That puts about 2 MB in `node_modules` and runs in a fraction of a second, which
suits hooks. A repository without a `package.json` can run it without installing,
at a second or more a run because npx checks GitHub each time:

```sh
npx --yes github:curtcox/todo#v0.1.0 next --who claude
```

The package holds only the command line, `src/` and the Fragment Kit code that
`link` loads; a test checks it holds every file the command line imports.

To convert a repository step by step, including its hooks, CI and an existing
`STATUS.md`, follow [Converting a repository to Tasklines](adopting-tasklines.md).

Run it:

- **In CI** on any repository with a `TASKS.md`, with `--strict` once the list
  is clean.
- **As a Claude Code hook**, so an agent sees its own mistakes as it makes them.
  A `PostToolUse` hook that exits 2 shows its error output to the agent. In the
  `.claude/settings.json` of a repository that installed it as above:

  ```json
  {
    "hooks": {
      "PostToolUse": [{
        "matcher": "Edit|Write",
        "hooks": [{ "type": "command",
          "command": "if [ -f TASKS.md ]; then npx tasklines check --strict TASKS.md >&2 || exit 2; fi" }]
      }]
    }
  }
  ```

  This repository's own hooks, in [.claude/settings.json](../.claude/settings.json),
  read the hook's input and check only when the edited file is `TASKS.md`, and
  use `$CLAUDE_PROJECT_DIR` because the command line lives here.
- **Before commit**, as a git hook, for people.

### 2. Warnings for near-miss and hidden fields

*Built*, in the Markdown reader, so the app, the command line, and GitHub and
Obsidian lists all see them:

- a word at the end of a title whose name is one edit from a field's (two for
  names of five letters or more, counting a swap of neighbours as one), and
  whose value would suit that field, warns: “`afer:cli` is not a field. Did you
  mean `after:cli`?” Requiring a suitable value keeps `set:union` or
  `color:red` quiet;
- fields that would have been read had reading not stopped warn: “`^pub` is
  read as text, because fields stop at `afer:cli`.” This covers bad values too,
  such as the `after:cli` before `due:2026-13-01`.

Only the run of field-like words at the end of a title is examined, so prose
earlier in the title never warns. Unknown words are still text, and an escape
such as `due\:diligence` still silences a warning. None of the gallery
examples gains a warning. Other formats with `key:value` words (todo.txt) do
not have these warnings yet.

### 3. `next` and `show`, with JSON

*Built*, in the same script. Both read `TASKS.md` unless given a file, and take
`--json`, `--format` and `--today` like `check`.

**`next [--who name] [--can a,b] [--limit n]`** lists tasks that can be worked
on now: ready or in progress, and with no unfinished parts (the parts are the
work). Those in progress come first, then by priority, due date and order in the
file. It shows ten unless told otherwise; `--limit 0` shows all.

A finished repeating task is listed again when it is due again: its interval has
passed since its `done:` date. It sorts as if that were its due date, and says so:

```text
TASKS.md:24: [x] Rotate the HashBin client secret who:curt (repeats, due again since 2027-12-11)
```

A month on from the 31st is the last day of the next month. Repeats with no done
date, or with a rule more complex than an interval, are not listed. `done` renews
one, in a Tasklines list: it sets its `done:` date to today (see
[verified edits](#4-verified-edit-commands)).

For the [example list](#one-repository) above:

```text
$ node scripts/tasklines.mjs next --who claude
TASKS.md:13: [ ] Warn on near-miss fields (part of ^check)
```

*Add a check command* is in progress, but its remaining part is the work, so
the part is listed. *Add next and show* waits for it.

With `--who`, it lists that person's tasks and unassigned tasks they can do:
every need is one of their capabilities or is provided by a finished task.
Their capabilities come from their `- @name can:` line, or from `--can`. Tasks
assigned to someone else are left out. Priorities are compared across formats:
`highest` to `lowest`, letters with `A` highest, and runs of `!`.

**`show REF`** explains one task, found by `^name` or by any line it spans
(the innermost task wins, so a part's line finds the part, and a note's line
finds the task it is under):

```text
$ node scripts/tasklines.mjs show npm
TASKS.md:16: [ ] Publish to npm ^npm who:curt needs:"npm token"
State: blocked
Section: Command-line tools
Held up because it:
  - waits for ^check “Add a check command” (line 11, active)
  - waits for ^next “Add next and show” (line 15, blocked)
  - needs “npm token”, which nobody and nothing provides
Problems:
  - warning: Nobody and nothing provides “npm token”.
Notes:
  Needs an npm account and token; nobody has one yet.
```

It also lists the task's parts, its progress, what it holds up, and for a
repeating task when it is next due.
`--json` gives the same as data, with each reason both in words and as fields.

If the list has errors, both say so on standard error and still answer, so JSON
on standard output stays clean. A missing task exits 1.

A Claude Code `SessionStart` hook prints its output into the new session, so
each session can begin with its options:

```json
{
  "hooks": {
    "SessionStart": [{
      "hooks": [{ "type": "command",
        "command": "if [ -f TASKS.md ]; then npx tasklines next --who claude; fi" }]
    }]
  }
}
```

### 4. Verified edit commands

*Built*, in the same script. Each edit is made by `src/edit/`, which reads the
result back and refuses it unless the task changed exactly as asked and no other
task changed at all. That guarantee is the reason to prefer these to editing the
text directly. `src/edit/` gained new kinds of edit for them, each with the same
re-read check: in progress, cancelled, who a task is assigned to, adding a note,
renewing a repeating task, and adding a task (checked by comparing every other task, allowing for the
shift in numbering).

| Command | Does | Refuses, unless `--force` |
| --- | --- | --- |
| `start REF [--who name]` | `[/]`, and adds the name to `who:` | Held-up, finished or not-yet-started tasks; a task assigned to someone else |
| `done REF` | `[x]` and `done:` today; a repeating task is renewed the same way, even if already ticked | A task with unfinished parts |
| `cancel REF` | `[-]` | — |
| `release REF [--who name]` | `[ ]`, and removes the name from `who:` | A task that is not in progress |
| `note REF TEXT` | Adds a line to the task's notes, after its parts | — |
| `add TITLE [FIELD…]` | Adds `- [ ] TITLE ^name FIELD…` at the end, at the end of `--section TITLE`, or as the last part of `--under REF` | — |

- `start`, `done`, `cancel` and `release` take `--note TEXT`, so the evidence or
  the reason goes in with the change.
- `add` names the task from its title (`Write the docs` becomes `^write-docs`),
  never reusing a name, unless `--name` gives one. Its fields are read back too:
  a field that would end up in the title (`due:tomorrow`) refuses the task.
- **Refused regardless of `--force`:** any edit that would not read back as
  asked; any edit that would add an error, such as a dependency cycle; and, by
  default, any edit to a list that already has errors (`--force` allows that
  one). A file that changed while it was being edited is not written.
- `--dry-run` shows the changed lines and writes nothing. `--json` reports the
  task after the edit, the changed lines, and any refusal.
- Writing goes through a temporary file beside the list, renamed into place.
- Text starting with `-` must follow `--`, as with most command lines:
  `note check -- "- a list item"`. That note would be refused anyway, since it
  would read back as a part, not a note.

#### Archiving finished tasks

`archive` moves finished tasks out of the list into its archive, `TASKS-done.md`
beside it (`--to FILE` names another), so the list stays short to read:

| Command | Moves |
| --- | --- |
| `archive REF…` | The tasks named, by `^name` or line number. Refused, all of them, if any cannot go |
| `archive --section TITLE` | Every task in the section that can go; says which it kept and why |
| `archive --all` | Every task in the list that can go; says which it kept and why |

`--section` and `--all` take `--before YYYY-MM-DD`, to move only tasks finished
before then: a task's latest `done:` date, its parts' included, must be earlier.
A cancelled task with no `done:` date is kept. Since there are several tasks, the
list is named with `--file`. `--dry-run` and `--json` work as for the other edits.

A task can go when:

- it is top-level, and it and all its parts are done or cancelled. Parts go with
  it, never on their own;
- it does not repeat, since a repeating task comes back. Sweeps pass over these;
- nothing left in the list waits for it or its parts (`after:`), and nothing
  unfinished left needs a capability that only it gives (`gives:`). What is left
  must check as cleanly on its own as before;
- the archive does not already use one of its names. Names are never reused:
  `add` avoids names in the archive, and `show` says where an archived task went.

In a sweep, holding one task back can hold back those it waits for, so in this
repository's own list the chain from ^evaluate to ^adopt stays until ^review,
which waits for ^adopt, is done.

Tasks are moved line for line, notes included, and nothing else is changed. In
the archive they go at the end of a section with the title they had, which is
made if missing; tasks before any heading go before the archive's first heading.
A section left with nothing but blank lines loses its heading; one with prose
keeps it. A new archive starts with a title and a line saying where its tasks
came from.

Archived tasks may still name tasks that stayed. `check` reads an archive
named like `TASKS-done.md` with the list beside it, so those names are reported
as information, not as missing. An archive elsewhere (`--to`) gets the warnings.

Each move is read back three ways before anything is written: the list must hold
every other task as it was, the archive every task it had and each moved one as
it was, and the two read together must resolve every name as before. The list
must gain no warning or error, and the archive no error. `--force` only allows
archiving from a list that already has errors; none of these checks can be
skipped. The archive is written first, then the list, so an interrupted run can
leave a task in both files but never in neither.

```text
$ node scripts/tasklines.mjs archive --all
TASKS.md: archived 2 tasks to TASKS-done.md
TASKS-done.md:7: [x] Pipeline ^node
TASKS-done.md:8: [-] Old idea ^idea
Kept ^check “Add a check command” (line 9, done): ^next “Add next and show” (line 10) waits for it.
```

Tasklines and Obsidian lists get every edit. GitHub checklists have no in
progress or cancelled boxes, so they get `who:` and notes but not `start` or
`cancel`. Tasks can be added and archived only in Tasklines lists. Other formats can be ticked
(`done`) but refuse the rest; `src/formats/editors.js` lists which edits each
format can make. Only Tasklines lists renew repeating tasks: there `every:` only
describes, while elsewhere completing one means something else (Obsidian's Tasks
plugin adds the next one as a new line), so other formats refuse rather than
guess.

```text
$ node scripts/tasklines.mjs start 13 --who claude
TASKS.md:13: [/] Warn on near-miss fields who:claude (part of ^check)
$ node scripts/tasklines.mjs done 13 --note "Merged in abc123"
TASKS.md:13: [x] Warn on near-miss fields who:claude (part of ^check)
$ node scripts/tasklines.mjs start next --who claude
“Add next and show” is held up: it waits for ^check “Add a check command” (line 11, active). Use --force to do it anyway.
```

`defer REF` puts a task off, and releases it if it was in progress: `--until DATE` sets its
`start:`, `--after NAME` makes it wait for another task in the list. It refuses a date that has
passed and a task that is finished.

#### Checking and planning across repositories

*Built.* `audit` finds tasks whose state or words mislead, and `agenda --who NAME` ranks one
person's work by how much it holds up. Both take files or folders; a folder without a
`TASKS.md` stands for the repositories in it. What they look for, and why, is in
[Problems in task lists](task-problems.md).

### 5. A `ref:` field (proposed)

`ref:https://github.com/curtcox/todo/pull/12` or `ref:62b0528` on a task, as a
list, for the issue, pull request or commit behind it. `check --strict` could
then require one on every ticked task, and the app could link it. Notes can hold
links today, so this is a convenience, but it is what makes "tick only with
evidence" checkable.

### 6. Cross-file names and a workspace (proposed, later)

A `workspace` file listing repositories and the path of each one's task list,
each with a short prefix. `after:api.schema` would then wait on task `schema` in
the repository with prefix `api`. `check --workspace` would resolve these, find
cycles across repositories, and report capabilities that one repository gives
and another still lacks. The app could show the combined list. The `.` would
need adding to names in `after:` only; today `.` is not allowed in a name, so
nothing existing changes meaning.

Worth it only once several repositories are tracked and their dependencies
change often. Until then, capabilities bridge them adequately.

### 7. Viewing in the app

*Built.* `link` prints a `#v1.` link (see [Links](url-format.md)) that opens
the list in Todo, so an agent can hand a person a picture of the plan:

```text
$ node scripts/tasklines.mjs link --layout graph --view tasks
https://curtcox.github.io/todo/?view=tasks#v1.N4Ig…
```

It is made by the app's own link writer (`src/config.js`), so it opens exactly
as the app would have saved it. The list's format is pinned as the command line
reads it (Tasklines for a `.md` file); `--layout`, `--show` and `--view` choose
how it is drawn, `--today` pins a date, and `--base` points it at another copy
of the app, such as `http://127.0.0.1:4180/`. `--json` adds the settings and the
link's length.

The link holds the whole list, compressed; nothing is sent anywhere. A long list
makes a long link, so check `length` before pasting one into a chat. HashBin
saving gives short links but is only for the owner's deployment, and stays a
person's choice.

### Not worth doing

- **Two-way sync with GitHub Issues, Linear or similar.** Two sources of truth
  diverge. Pick one per project. A one-way export of open tasks to issues is
  possible later if outside contributors need it.
- **Times, leases or locks in the format.** Git already timestamps every claim
  and serialises pushes. A stale-claim report from `git blame` costs nothing in
  syntax.
- **Automatic scheduling or assignment.** Out of scope for Todo (see the plan),
  and agents choosing their own work by `next` is simpler.
- **A custom git merge driver.** Line-per-task keeps conflicts small, and
  `check` in CI catches bad resolutions.

## Compared with other approaches

| Approach | Strengths | Weaknesses for agents |
| --- | --- | --- |
| Plain `TODO.md` checklist | Zero learning | No names, dependencies or reasons for blocking |
| Spec-style `tasks.md` (a numbered checklist per feature) | Good for one feature's steps | Little structure across features; no capabilities or people |
| Issue trackers (GitHub Issues, Linear) | Discussion, notifications, permissions | Outside the repository; agents need API access and tokens; harder to review a plan as a diff |
| JSON or database task stores built for agents | Precise, easy for tools | Poor to read and review as a person; another tool to install |
| **Tasklines** | Readable, diffable, rich model, views in the app | Silent typos; no command line yet; one file only |

Tasklines sits between a checklist and a tracker: richer than the first, kept
with the code unlike the second, and still readable by a person reviewing a
pull request. Its capability model is unusual and is the best part of the fit:
it says what is missing, not only what comes first.

## Suggested order

1. ~~Adopt the conventions and protocol in this repository's own `AGENTS.md`,
   with a `TASKS.md` for its next work.~~ Done, with both hooks and
   `npm run check` running `check --strict`. Learn from a few weeks of use.
2. ~~Add near-miss warnings to the parser, and the `check` command.~~ Done.
   Add the CI step and Claude Code hook in each repository that adopts a
   `TASKS.md`.
3. ~~Add `next` and `show` with JSON.~~ Done. Add the session-start hook where
   a `TASKS.md` is adopted.
4. ~~Add verified edit commands, extending `src/edit/` with its re-read check.~~
   Done.
5. Decide on `ref:` and on cross-file names from what steps 1 to 4 show.

## Open questions for the owner

- ~~Should the command line live here (`scripts/`, reusing `src/`) or as a
  separate package other repositories can install?~~ Decided 2026-12-12: it stays
  here, sharing `src/` with the app, and other repositories run it from GitHub
  with `npx`, pinned to a tag. Publishing to npm can come later if needed.
- Which repositories would be tracked together, and are their dependencies
  frequent enough to justify cross-file names?
- Should agents ever tick `#external` tasks, for example after verifying a
  deploy with a read-only check?
- Is one file per repository right, or one file per milestone or feature?
