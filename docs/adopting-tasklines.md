# Converting a repository to Tasklines

A repeatable procedure for moving an existing repository's work tracking into a
`TASKS.md` [Tasklines](formats/tasklines.md) list. The tools and rules it sets up
are explained in [Tracking agent work](agent-tracking.md); this page only says
what to do, in order.

It is written for a coding agent working in the target repository, with the
owner (`@curt`) reviewing. Follow it in order. Where a step says to stop and ask,
ask the owner and wait.

## What you end with

- `TASKS.md` at the root: the only record of what is done, in progress and left.
- The old status record (`STATUS.md`, a `TODO.md` checklist and the like) gone,
  and every reference to it pointing at `TASKS.md` instead.
- A Work tracking section in `AGENTS.md`.
- The command line, `tasklines`, pinned to a release of
  [curtcox/todo](https://github.com/curtcox/todo).
- Claude Code hooks in `.claude/settings.json`: the session starts with
  `next --who claude`, and every edit to `TASKS.md` is checked.
- A CI workflow that runs `check --strict` on `TASKS.md`.
- One commit with all of it, so there is never a moment with two sources of truth.

## Fixed choices

These were decided once for every repository. Don't reopen them during a
conversion.

| Question | Answer |
| --- | --- |
| What happens to `STATUS.md`? | It is replaced by `TASKS.md` and deleted. Its row IDs become task names: row `L19` is `^L19`. |
| What happens to plans in `todo/`, `TODO/` and `done/`? | They stay, as design documents. Tasks link to them in notes. |
| Who is declared? | `@curt` and `@claude`, plus resources for outside services and other repositories. |
| How is the command line run? | A devDependency where there is a `package.json`; `npx` from GitHub where there is not. Both pinned to the same tag. |
| …unless the package files must not change | Use `npx` where `package.json` ships (a library's release copies it), where `package-lock.json` feeds a build hash (gallery fingerprints), or in a fork that tracks upstream. |
| GitHub issues | Stay where they are. They are not imported unless the owner says so. |

## 0. Before you start

1. Work from a clean checkout, on the branch the repository's own rules say to
   work on, and bring it up to date first: `git pull --ff-only`. Pull again
   before committing (step 10): a conversion touches `AGENTS.md`, which others
   edit often.
2. Check `node --version` is 22.12 or later.
3. Find the latest release tag of the command line, and use it everywhere this
   page says `TAG`:

   ```bash
   git ls-remote --tags --refs https://github.com/curtcox/todo | sed 's|.*refs/tags/||' | sort -V | tail -1
   ```

4. Read the repository's `AGENTS.md` and `CLAUDE.md`. Its rules for commits,
   tests and pushing still apply.

## 1. Find what tracks work today

```bash
ls STATUS.md TASKS.md TODO.md TODO todo todo.txt PLAN.md ROADMAP.md done 2>/dev/null
grep -rlE 'STATUS\.md|TODO\.md|todo\.txt' --exclude-dir=node_modules --exclude-dir=.git .
gh issue list --state open --limit 20
```

Sort what you find into these:

| Found | What it becomes |
| --- | --- |
| `STATUS.md` with rows and IDs | Tasks, one per row (step 3) |
| A Markdown checklist (`TODO.md`, the checklist part of `PLAN.md`) | Tasks; boxes keep their state |
| A plan's numbered phases marked `(done.)` or not | One task per phase (step 3) |
| A numbered "Still open" or "Open questions" list in a plan, some items marked built or decided | Tasks: open items as `[ ]`, built or decided ones as `[x]` in a "Done and decided" section |
| `todo.txt` | Tasks; its priorities, contexts and projects become `pri:`, tags and sections |
| `todo/<plan>.md`, `TODO/<plan>.md`, `done/<plan>.md` | Stay as they are; linked from task notes |
| A plan's numbered steps or checklist of remaining work | Stay in the plan as the how-to. Whether they are done is told by `TASKS.md` only (step 5) |
| `TODO` and `FIXME` comments in code | Stay in the code. Don't sweep them in |
| Open GitHub issues | Stay in GitHub. Mention the count to the owner |
| A machine-readable record of the product's status, such as a ledger of limitations that generates docs (`docs/compatibility.json`) | Stays. It says what the product does, not what work is left. Tasks cite its IDs |
| An ordered work queue in a roadmap (rows with order, tier, IDs, work, completion evidence) | Tasks in the same order (step 3); the roadmap keeps its rules |
| Declared deviations from the ecosystem principles in `AGENTS.md`, each with a "Plan:" | The declarations stay (the principles require them). Each plan becomes a task in an "Ecosystem principles" section, and each deviation names its task (step 3) |
| Decision records with their own IDs (`T…` in `docs/DECISIONS.md`) | Stay. Citations of them that went through the status file (`STATUS T3`) become `DECISIONS T3` (step 5) |
| A `TASKS.md` already | The repository is converted; skip to step 6 and check the wiring |

**Stop and ask** if:

- there is more than one status record and they disagree;
- the status is a matrix rather than a list, for example items down the side and
  stages across the top, with a mark in each cell (`money-problems` tracks
  episodes this way). Propose a shape, such as one task per item with a part per
  unfinished stage, and wait;
- nothing tracks work at all. Ask what open work to start the list with.

On macOS `TODO` and `todo` are the same folder, so `ls` may list it twice.

## 2. Install the command line

With a `package.json`:

```bash
npm install --save-dev github:curtcox/todo#TAG
npx tasklines --help
```

The package is named `todo` in `devDependencies`; the command is `tasklines`.

If npm reports vulnerabilities, check whether they were there before: run
`npm audit --package-lock-only` on a copy of the old `package.json` and lock file.
The command line has no dependencies, so a report is almost always older. Don't
fix it in the conversion; once `TASKS.md` exists, `tl add` it as a task and say so
in the report.

Without a `package.json`, don't add one. Run it as:

```bash
npx --yes github:curtcox/todo#TAG --help
```

The rest of this page writes `tl` for whichever of the two applies.

## 3. Write TASKS.md

Start from this skeleton. Keep the header short; the rules go in `AGENTS.md`.

```markdown
# <Project>: work

The work list for this repository, in [Tasklines](https://github.com/curtcox/todo/blob/TAG/docs/formats/tasklines.md).
Agents: see "Work tracking" in [AGENTS.md](AGENTS.md).

- @curt Owner can:decide,review,release,secrets,ops,legal
- @claude Coding agent can:js,tests,docs

## <First section>

- [ ] …
```

- Give `@claude` the languages the repository is written in (`js`, `python`,
  `css`, `shell`…), plus `tests,docs`.
- Add a resource line for each outside service or other repository that work
  waits on: `- @tally The shared ledger, in ../tally`. Give it `can:` only for
  what it already provides. See
  [External services](agent-tracking.md#external-services) and
  [Several repositories](agent-tracking.md#several-repositories).
- Keep useful status prose (the date last audited, what is in production, the
  overall state) as plain lines under the header. Drop the symbol legend and the
  rules for keeping the file current: `AGENTS.md` replaces them.

### From STATUS.md

Keep its sections, their order and any line of prose under a section heading.
Read each table's header row first: the columns differ between repositories,
and some put the ID inside the item text (`A1 in-person pairing …`) or at its
end (`… (T19)`).

A status file of more than a dozen rows is best converted by a short script you
write for the purpose (it does not belong in the repository): it reads the
tables, writes one task per row with its notes, and takes the judgement calls
below from a small table of per-row overrides. That avoids copying errors, and
the overrides are the list of judgement calls to report in step 10.

Each row becomes one task:

```markdown
- [/] TAKE IT DOWN Act removal process for non-consensual intimate images ^L19 needs:legal who:curt
  Built in code: dispute reason, alerts, admin page, notice at /take-it-down.html.
  Left: set ALERT_WEBHOOK_URL (S3); confirm the notice wording (docs/legal-review.md item 8).
```

| Row | Task |
| --- | --- |
| ID | The name, as written: `^L19`, `^D4`, `^A1`. Names are case-sensitive and must be unique. A row without an ID gets a short name made from its title |
| Item | The title, unchanged in meaning. Move anything after the first clause into a note |
| Notes / reference column, and any text after the status symbol | Notes: indented lines under the task, one sentence per line (split at `. `, not at `;`). No note line may start with `- `, or it becomes a part |
| A row with more cells than the header | Look at why. A `\|` inside the text (`<github\|microsoft>`) splits a cell: rejoin the pieces with `\|`. A real extra column: join it into the notes |
| ✅ | `[x]`. Add `done:` only if the row gives the date (`✅ 2026-11-27`) or `git log` does; never guess one |
| ✅ but superseded, dropped or "not needed" before it was done | `[-]`, with the reason as a note |
| ✅ and done, then superseded later | `[x]`; the row's text already says what replaced it |
| 🚧 | `[/]`. Add `who:` only if the row names who |
| 🟨 (built; a live or owner step remains) | `[/]`. Read what the row says is left. All of it the owner's: add `who:curt` (and the owner fields below). Some of it code: add a part per piece of code work without `who:`, and a part with `who:curt` for the owner's piece; the task itself gets no `who:`. All of it code: no `who:` |
| ⬜ | `[ ]` |
| ❓, or any decision row (`D…`) still open | `[ ] … needs:decide who:curt` |
| Owner `code` | No `who:`. Anyone who can may do it |
| Owner `ops` | `who:curt needs:ops #external` |
| Owner `legal` | `who:curt needs:legal` |
| Owner `owner`, or a decision | `who:curt needs:decide` |
| No owner (`—`), such as a standing "add a row per request" | `who:curt`, so agents leave it alone |
| Two owners (`code/ops`) | The person's fields, plus a part for the code if it is not done |

Turn waiting into fields only where the row says so plainly: "Do last" becomes
`after:` the other open tasks of its section; "needs S3" or "after L24 is live"
becomes `after:S3` or `after:L24`. Leave other mentions of IDs as text. A wait on
another repository's row (`tally B8`) stays text, or becomes an `#external` task
assigned to that repository's resource, which the work waits on with `after:`.

**Keep notes short enough to read in `tl show`.** A row whose cell runs to many
sentences of history, or paragraphs after a table that log one row's progress,
move verbatim to a file in `todo/` named for the row's topic, under a heading
that says where they came from. The task keeps a note linking to it, and keeps
the row's own cell as notes when that is a reasonable length.

Sections of `STATUS.md` that are not work, such as a "What's done" table of
finished areas and their plans, move to where they are read: an index of
finished plans belongs in `done/README.md`. Paragraphs after a table that log
progress move to the task they are about; if their label is ambiguous (another
repository's row ID, say), say which task you chose in the report.

A part whose work is in another repository (bumping a pin there, adopting
something there) stays a part here, with a note naming the repository. It shows
in this repository's `next`, so it is not forgotten.

Bullet lists in `STATUS.md` that are not tables ("Open owner decisions",
"Remaining") become tasks too, in sections of the same names.

### From checklists and todo.txt

Copy the items, keeping their boxes. Give a name to every open item that
anything waits on, or that an agent will work on; turn "after X" and "blocked by
X" in the text into `after:`. Nested items become parts.

### From a plan's "Still open" list

Items there usually have no IDs. Name each task from its subject (`^hashbin-client`,
`^real-phone`). Split an item into one task per outcome: "built, but fixing the data
upstream remains" is a `[x]` task for what was built and an open task for what remains.
An item that waits on another project's release becomes an `#external` task assigned to
that project's resource, which the work waits on with `after:`.

### From a plan's phases

One task per phase, named from its subject (`^scaffold`, `^markwhen`), in the plan's
order, with `after:` where the plan says a phase builds on another. A phase that
bundles several outcomes ("layouts, polish, an accessibility pass, deployment and live
checks") gets a part per outcome.

Check each unfinished phase's outcomes against the repository before writing them:
some may have landed without the plan saying so (a deploy workflow that succeeds and a
site that answers; a renderer file that exists or doesn't). Tick what has landed, with
the evidence as a note. A vague outcome ("polish") becomes a note asking for parts to
be added as they are found, not a task.

Then take the status out of the plan (step 5): remove its `(done.)` markers, and say
once, where the phases start, that `TASKS.md` tracks them.

### From an ordered queue

Keep the queue's order: write the tasks in it, and say in the section's prose to take
them in order. Give tiers as tags (`#P0` … `#P3`), not `pri:`: `next` sorts by priority
before file order, so `pri:` would reorder a queue whose order deliberately differs from
its tiers. Name each task by its slice ID (`^LEDGER-1`). Put the cited IDs, the work and
the completion evidence in notes, the evidence as a line starting `Done when:`. A slice
that is a chain (`A → B → C`) becomes parts linked by `after:`. A slice that is partly
outside the repository (a licence to buy, a test in a paid app) splits into the part an
agent can do now and an owner part that waits on it.

A task found during the conversion goes at the end of its section, where `tl add` puts
it. Leave its place in an ordered queue to the owner, and say so in the report.

### From declared deviations

One task per deviation's plan, in an "Ecosystem principles" section whose prose says to
remove the deviation in the commit that finishes its task. Name the task from the plan
(`^topup-fee`) and put the cited rule (`§4.2.2a`) and the evidence in notes. A plan the
owner decides, confirms or sets gets `needs:decide who:curt` (or `needs:ops` for
dashboards and alerts). A deviation whose plan finishes an existing row joins that task
as parts. Add `Task: ^name` to each deviation in `AGENTS.md`.

### Rules while writing

- One task per line, fields at the end. Never wrap a task line.
- Only the task's own name may follow a `^` on its line. Another repository's task in a
  title is written `(hashbin task L24)`, not `(hashbin ^L24)`.
- A 🟨 row that names no step left still gets `[/]`, `who:curt` and a note asking the
  owner to confirm and tick it. Don't tick it for them.
- Links from notes to moved logs name the file, not a heading anchor: GitHub's anchors
  for headings like `## L1: Enable deployment` are not the row ID.
- Names are permanent: keep every old ID, even of finished rows, so commits that
  cite `L19` still find `^L19`. Keep finished rows in their sections; archiving
  comes later, with `tasklines archive` (see
  [Policies](agent-tracking.md#policies)).
- No secrets anywhere: name the capability (`needs:"npm token"`), not the value.
- Parts do not inherit `who:` from their parent. Give each owner part its own `who:curt`.
- There is no `before:` field. Put `after:` on the task that waits.
- Parts already hold up their parent: an `after:` from a parent to its own part is a cycle.
- `needs:"…"` that no declared resource provides is a warning. For something another
  project must do, add a part `who:<resource> #external` instead, with a note naming
  that project's task.
- A decision that blocks only part of a task is a sibling task, not a part, or the
  rest of the work waits on it too.

## 4. Check the list

```bash
tl check --strict TASKS.md
tl next --who claude
tl next --limit 0
```

- `check --strict` must pass. A warning about a field that is not a field
  usually means a typo or a word that needs escaping (`due\:diligence`).
- Every row must have arrived. Before deleting `STATUS.md`, check every ID it
  holds is a name in `TASKS.md`. For IDs in the first column:

  ```bash
  for id in $(grep -oE '^\| *[A-Z]+[0-9]+ *\|' STATUS.md | tr -d '| '); do
    grep -qE "\^$id( |$)" TASKS.md || echo "missing $id"
  done
  ```

  Adapt the pattern where the IDs sit elsewhere. Where rows have no IDs, compare
  the number of status rows with the task count `check` prints.
- Read `next --who claude`. It should list the code work that is ready, and
  nothing that is the owner's. If it lists owner work, that task lacks `who:curt`.
- Run `tl show` on two or three blocked tasks and check the reasons are right.

## 5. Retire the old record

A checklist inside a published document that is translated or hash-stamped (its
translations would go stale) stays where it is. Add one task per area that points at
it, and say in `TASKS.md`'s header that the checklist keeps its own state. Documents
that are rendered into a site (Markdown to HTML, offline manifests) must be regenerated
after the pointer is added; link `TASKS.md` there by its GitHub URL, since the site
does not publish it.

1. Delete `STATUS.md` (or the old checklist) with `git rm`.
2. Change every reference to this repository's status file: `AGENTS.md`,
   `CLAUDE.md`, `README.md`, `.github/copilot-instructions.md`, docs, plans,
   scripts, tests and code comments. Search for the bare word too
   (`grep -rn STATUS`), since rows are often cited as `STATUS L3`. "Its STATUS
   row" becomes "its task in `TASKS.md`"; "(STATUS L3)" becomes "(task L3)".
   A decision ID cited through the status file (`STATUS T3`, where `T…` rows live in
   `docs/DECISIONS.md`) becomes `DECISIONS T3`.
   Leave alone citations of *another* repository's status (`DBA STATUS B17`,
   `tally STATUS B8`: any name before `STATUS`), vendored code, and names that
   merely contain the word (`MAX_STATUS_INDEX`). In dated records such as
   acceptance evidence, change only the line that points at the file. Leave
   recorded or published media (video scripts, scenes, narration) as they are,
   and list them in the report. If you script this pass, read its diff: a
   pattern that is right for one repository's citations is wrong for another's.
3. Point a command that summarized the old file, such as `npm run status`, at
   `tasklines next --limit 0`, keeping its name so habits and docs still work,
   and delete the script it ran. If tests read the old file, ask the
   owner before deleting them.
4. In plans, replace status kept in the plan ("Status: in progress", a checked-off
   step list) with a link to the task: "Tracked as `^L22` in TASKS.md". Leave the
   design and the steps themselves.
5. If status lived in a section of a plan (`PLAN.md` §8, "Still open"), replace
   the section's body with a pointer to `TASKS.md`, keeping its heading and
   anchor, and map its old item numbers to task names ("§8.1 `^hashbin-client`"),
   so citations elsewhere still lead somewhere. Then change those citations
   (`PLAN §8.1`, `(§8)`) to name the task.
6. A status line in a plan that the old record had already overtaken ("owner work is
   left (L1–L5)" after L1–L5 passed) is corrected in the same edit that points it at
   `TASKS.md`.
7. Check file-size limits before editing a doc that is near one: a plan 1 byte under
   its limit fails on any net growth, and the limit is never raised. Keep pointer edits
   no longer than what they replace, and leave historical lists ("the scaffold added
   `STATUS.md`") as they were.
8. Replace the repository's old "Plans and status" rules in `AGENTS.md` with the
   section in step 6. Keep what is still true of plans: they are written to be
   picked up cold, and move to `done/` when finished, in the same commit that
   ticks their task.

## 6. Add the agent rules to AGENTS.md

Add this section, filling in how `tl` is run (step 2). Keep anything
repository-specific the old rules said that still holds, such as which work needs
the owner.

````markdown
## Work tracking

Work is tracked in [TASKS.md](TASKS.md), a
[Tasklines](https://github.com/curtcox/todo/blob/TAG/docs/formats/tasklines.md) list:
the only record of what is done, in progress and left. Plans in `todo/` hold the
design; their tasks link to them. Run the command line as `npx tasklines` (below
as `tl`). Use it instead of editing the list by hand when it can make the change:
its edits are read back and refused if anything else would change.

1. At the start, `tl next --who claude` lists what you can do (a hook prints it).
   `tl show REF` explains a task.
2. Before working on a listed task, claim it: `tl start REF --who claude`. Commit
   the claim on its own.
3. Add a note for the next session only when there is something it needs:
   `tl note REF '…'`, one line.
4. Finish with evidence, in the commit with the work: `tl done REF --note '…'`.
   Or give it back with a reason: `tl release REF --who claude --note '…'`. Name
   the task's `^id` in the commit message.
5. New work found along the way: `tl add "Title" [fields]`, with `after:` or
   `needs:` if it waits on something. Don't start it unless asked.

- Never tick a task assigned to someone else, or tagged `#external`; add a note
  instead. Tasks needing secrets, dashboards, payment or legal decisions are
  `who:curt`: prepare what can be prepared in code, then say what is left.
- When the owner answers a decision task in a session, tick it and quote the answer. "Not
  now" is an answer too: give the task a `start:` date, or `after:` what it waits for.
- `[/]` means someone is working on it now. When work stops, release it and say what is left.
- Put notes in single quotes, or the shell replaces `$` and backquotes.
- Never use `--force` to get past a refusal without saying why in a note.
- Steps within one session stay in the session's own todo list, not here.
- Never put secrets in the list. Name what is needed: `needs:"npm token"`.
- CI runs `tl check --strict`, so the list must stay free of warnings.
````

In a repository without a `package.json`, write
`npx --yes github:curtcox/todo#TAG` for `npx tasklines`. If `CLAUDE.md` only
says `@AGENTS.md`, leave it.

A repository with no `AGENTS.md` gets a short one: what the repository is, where
its design lives, a table of its commands (from `package.json`, each checked),
what a push to its main branch does, and the Work tracking section. Write only
what you checked; don't invent conventions. Add a `CLAUDE.md` holding
`@AGENTS.md`, as the other repositories do.

## 7. Add the Claude Code hooks

Merge these into `.claude/settings.json`, keeping any hooks already there. Both
use the installed command when `node_modules` has it and fall back to `npx` from
GitHub otherwise, so they also work in a fresh clone and in a repository without
a `package.json`. Put the real tag in both.

If `.gitignore` ignores `.claude/`, narrow it to `.claude/*` and `!.claude/settings.json`,
so the shared hooks are committed and local settings are not.

```json
{
  "hooks": {
    "SessionStart": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "cd \"$CLAUDE_PROJECT_DIR\" && [ -f TASKS.md ] || exit 0; tl() { if [ -x node_modules/.bin/tasklines ]; then node_modules/.bin/tasklines \"$@\"; else npx --yes github:curtcox/todo#TAG \"$@\"; fi; }; tl next --who claude || true",
            "timeout": 60
          }
        ]
      }
    ],
    "PostToolUse": [
      {
        "matcher": "Edit|Write",
        "hooks": [
          {
            "type": "command",
            "command": "grep -qE '\"file_path\" *: *\"[^\"]*TASKS\\.md\"' || exit 0; cd \"$CLAUDE_PROJECT_DIR\" || exit 0; tl() { if [ -x node_modules/.bin/tasklines ]; then node_modules/.bin/tasklines \"$@\"; else npx --yes github:curtcox/todo#TAG \"$@\"; fi; }; tl check --strict TASKS.md >&2 || exit 2",
            "timeout": 60
          }
        ]
      }
    ]
  }
}
```

The `PostToolUse` hook checks only edits to `TASKS.md`, and exits 2 on a problem
so the agent sees the message. Make sure `.claude/settings.json` is committed and
not ignored (`git check-ignore .claude/settings.json` prints nothing).

## 8. Add the CI check

Add `.github/workflows/tasks.yml`. It is separate from the repository's own
workflows, so it needs no knowledge of how they are built, and costs a few
seconds.

```yaml
name: Tasks
on:
  push:
    branches: [main]
  pull_request:
permissions:
  contents: read
jobs:
  check:
    runs-on: ubuntu-24.04
    timeout-minutes: 5
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
      - uses: actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1
        with:
          node-version: '22'
      - run: npx --yes github:curtcox/todo#TAG check --strict TASKS.md
```

Use the branch name the repository deploys from. A repository whose objects are SHA-256
(`git rev-parse --show-object-format`) cannot use `actions/checkout`; check out with
plain `git` as its other workflows do. If its `npm run check` (or
equivalent) is what agents are told to run before committing, also add
`tasklines check --strict TASKS.md` to it.

## 9. Verify

1. `tl check --strict TASKS.md` passes.
2. Pipe-test the hooks, as Claude Code will run them:

   ```bash
   export CLAUDE_PROJECT_DIR="$PWD"
   jq -r '.hooks.SessionStart[0].hooks[0].command' .claude/settings.json | sh
   echo '{"tool_input":{"file_path":"'"$PWD"'/TASKS.md"}}' | sh -c "$(jq -r '.hooks.PostToolUse[-1].hooks[0].command' .claude/settings.json)"; echo "exit $?"
   echo '{"tool_input":{"file_path":"'"$PWD"'/README.md"}}' | sh -c "$(jq -r '.hooks.PostToolUse[-1].hooks[0].command' .claude/settings.json)"; echo "exit $?"
   ```

   The first prints the `next` list. The second prints the check line and exit 0.
   The third prints nothing and exit 0. Then break a field in `TASKS.md`
   (`after:` to `afer:`), run the second again, expect exit 2, and undo it.
   (`[-1]` assumes the Tasklines hook is the last `PostToolUse` entry.)
3. `grep -rn 'STATUS\.md' --exclude-dir=node_modules --exclude-dir=.git .` finds
   nothing that still treats it as live.
4. Run the repository's own tests and checks, as its `AGENTS.md` says.
   Don't pipe a check into `tail` inside a `&&` chain: the pipe hides its exit code.
   If a check fails, compare with the tree before your change (`git stash -u`). Before
   `git add -A`, read `git status --short`: test runs can rewrite tracked files (lock
   files, generated output), and those don't belong in the commit.
   Where the lint formats Markdown (prettier through ESLint), let it format
   `TASKS.md` and run `check` again: notes indented to six spaces still parse. Say in
   the Work tracking section to format after `tl` edits.
5. If the repository deploys a site from its files, check that `TASKS.md`,
   `AGENTS.md` and `.claude/` are not published: a staging allowlist leaves them
   out, while Pages serving the repository root publishes them.

`next --who claude` may list nothing: in some repositories everything left is the
owner's or another project's. That is a correct result, not a failed conversion.

## 10. Commit and report

If the repository lands changes through pull requests (its `AGENTS.md` says
so, or its history is merges of PR branches), do the conversion on a branch,
say `tasklines`, and in the Work tracking section say claims and ticks go in
the pull request's branch.

Pull first (`git pull --rebase`); if `AGENTS.md` conflicts, keep both the new
Work tracking section and whatever others added, and fix any `STATUS` citations
in what they added. Commit everything in one commit,
`Track work in TASKS.md (Tasklines)`.

Before pushing, look at what a push to that branch starts
(`grep -n -A3 '^on:' .github/workflows/*.yml`). If it deploys to production, as
it does in several of these repositories, ask the owner before pushing, even
though the change is to docs and tooling. On a branch, ask before pushing it
and opening the pull request. Otherwise push if the repository's rules say to. After the push, check the Tasks workflow passed.

Tell the owner:

- how many tasks, how many open, and what `next --who claude` lists;
- rows that needed judgement: mixed owners, parts you created, guessed waits,
  superseded rows, text moved to `todo/`, anything without an ID;
- references changed, and scripts or tests removed;
- open GitHub issues, if any, that are not in the list.

## Later: moving to a new release

To move a repository to a newer `TAG`, change it in every place it appears
(`package.json` and the lock file via `npm install --save-dev github:curtcox/todo#NEW`,
`.claude/settings.json`, `.github/workflows/tasks.yml`, the links in `TASKS.md` and
`AGENTS.md`), then run `tl check --strict TASKS.md`:

```bash
grep -rn 'curtcox/todo' --exclude-dir=node_modules --exclude-dir=.git .
```
