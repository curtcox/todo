# Tracking agent development work in Tasklines: an evaluation

This evaluates keeping [Tasklines](formats/tasklines.md) files in repositories to
track and manage development work done by coding agents such as Claude Code,
across one or more repositories and the external services they depend on. It
says how such files are best used today, where the format and tools fall short,
and which additions look worth making.

Nothing here changes the format. Proposals are marked as such. Three of the
recommendations are built: the near-miss warnings, the `check` command, and the
`next` and `show` queries.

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
   eye and could not check its own edits. *Fixed for reading:* `check`
   validates a file, `next` says what can be worked on, and `show` explains one
   task. Edits are still made by hand.

Both were cheap because the pipeline is DOM-free and runs in Node.
Cross-repository references are worth adding only once several repositories
are really tracked this way.

| Approach | Worth it? | Cost |
| --- | --- | --- |
| Conventions and an agent protocol in `AGENTS.md` | Yes, now | None |
| `check` command, run by CI and by agent hooks | Yes; **built** | Small |
| Warn on near-miss and swallowed fields, in the parser | Yes; **built** | Small |
| `next` / `show` queries with JSON output | Yes; **built** | Small |
| Verified edit commands (`start`, `done`, `note`, `add`) | Yes | Medium |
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
- **Claim before working.** Set `[/]` and `who:` and commit that alone, before
  the work, so other sessions see the claim when they pull. A claim is the
  commit; `git log -L` or `git blame` gives its age. Release a claim you abandon:
  set `[ ]` and say why in a note.
- **Tick only with evidence.** Set `[x]` and `done:` in the same commit as the
  work, or add a note naming the commit or pull request. Work that is merged
  elsewhere, or deployed, is ticked only once it is.
- **Agents do not tick a person's tasks.** Tasks needing secrets, payment,
  approval or production access are `who:` a person. An agent may add notes to
  them.
- **Notes are for the next session.** Two or three lines: what changed, what is
  left, what was surprising. Detailed reasoning goes in commits or pull requests.
- **Cancel, don't delete.** Use `[-]` with a note, so dependents still resolve
  and the history reads.
- **Archive whole sections**, never single tasks, once nothing open waits on
  them. Move them to `TASKS-done.md`; until cross-file names exist (below), check
  that nothing still names them.
- **Session-level steps stay in the session.** Claude Code's own todo list is for
  the steps of one turn. `TASKS.md` is for work that outlives a session. Copying
  every step into it makes noisy diffs and conflicts.
- **No secrets, ever.** Not in titles, notes or image URLs. Name the capability
  (`needs:"npm token"`), not the value.

### A session protocol for agents

1. Pull, then list what you can work on: `next --who claude`. Use `show` on
   a task before starting it.
2. Claim one, commit the claim.
3. Work. Record in notes only what the next session needs.
4. Tick with evidence, or release with a note. Commit with the task's `^id` in
   the message.
5. If you find new work, add it as an open task with a name and, if it waits on
   something, `after:` or `needs:`. Don't start it in the same session unless
   asked.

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
- Put dashboards and consoles in notes as links. They are not fetched.
- `every:` marks recurring chores such as rotation and renewals. Nothing fires;
  a `next` query that lists repeating tasks whose last `done:` is older than
  their interval would remind (proposed).

## Tools and enhancements

In the order worth building. The first three are built.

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
Node 22.12 and this repository, but nothing installed: another repository can
run it from a checkout of this one.

Run it:

- **In CI** on any repository with a `TASKS.md`, with `--strict` once the list
  is clean.
- **As a Claude Code hook**, so an agent sees its own mistakes as it makes them.
  A `PostToolUse` hook that exits 2 shows its error output to the agent. In the
  repository's `.claude/settings.json`, with `TODO` set to a checkout of this
  repository:

  ```json
  {
    "hooks": {
      "PostToolUse": [{
        "matcher": "Edit|Write",
        "hooks": [{ "type": "command",
          "command": "if [ -f TASKS.md ]; then node \"$TODO/scripts/tasklines.mjs\" check --strict TASKS.md >&2 || exit 2; fi" }]
      }]
    }
  }
  ```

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

It also lists the task's parts, its progress and what it holds up.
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
        "command": "if [ -f TASKS.md ]; then node \"$TODO/scripts/tasklines.mjs\" next --who claude; fi" }]
    }]
  }
}
```

### 4. Verified edit commands

`start <id>`, `done <id>`, `cancel <id>`, `note <id> "text"`, and
`add "title" [fields…]` (which generates a free `^id`). Each would use
`src/edit/`, which already re-reads the result and refuses an edit that changes
any other task. That guarantee is the main reason to prefer these over an agent
editing text directly. It needs new edit kinds (`active`, `cancelled`, notes,
`who:`, adding a task); each needs the same re-read check, never a weaker one.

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

`tasklines link TASKS.md` could print a `#v1.` link (see
[Links](url-format.md)) with `layout:graph` or `board`, so an agent can hand a
person a picture of the plan. Long lists exceed a link's practical length;
HashBin saving is only for the owner's deployment and should stay a person's
choice.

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

1. Adopt the conventions and protocol in this repository's own `AGENTS.md`, with
   a `TASKS.md` for its next work. Learn from a few weeks of use.
2. ~~Add near-miss warnings to the parser, and the `check` command.~~ Done.
   Add the CI step and Claude Code hook in each repository that adopts a
   `TASKS.md`.
3. ~~Add `next` and `show` with JSON.~~ Done. Add the session-start hook where
   a `TASKS.md` is adopted.
4. Add verified edit commands, extending `src/edit/` with its re-read check.
5. Decide on `ref:` and on cross-file names from what steps 1 to 4 show.

## Open questions for the owner

- Should the command line live here (`scripts/`, reusing `src/`) or as a
  separate package other repositories can install? Here is quicker; a package
  is what several repositories would need.
- Which repositories would be tracked together, and are their dependencies
  frequent enough to justify cross-file names?
- Should agents ever tick `#external` tasks, for example after verifying a
  deploy with a read-only check?
- Is one file per repository right, or one file per milestone or feature?
