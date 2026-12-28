# Problems in task lists

What goes wrong in `TASKS.md` lists shared by a person and coding agents, how common it was,
and which tools find or fix it. From a study on 2026-12-27 of 38 repositories: 1,878 tasks, 912
of them open. Every list passed `check --strict`. The syntax was right; what the tasks *said
about themselves* often was not.

Counts marked ≈ come from matching text. The rest come from the parsed lists.

## The problems

### The state is wrong

| | Problem | Seen | Harm to an agent | Harm to a person |
| --- | --- | --- | --- | --- |
| 1 | **The owner's queue has no order.** Decisions, console work, device checks and legal work are mixed | 277 tasks ready for the owner, 1 with a priority | Waits, with no idea for how long | Can't see which ten minutes would free the most work |
| 2 | **"In progress" means parked.** `[/]` was used for "the code is done, someone's steps are left" | 118 tasks `[/]`, 11 held by an agent | Can't tell a live claim from an old one | Can't see what is moving |
| 3 | **Work finished in one repository still blocks another.** Nothing joins the lists | 4 tasks held up by finished work; one shipped release open in 28 lists | Skips work it could do, or uses `--force` (noted in 26 repositories), which wears the warning out | Is told things are blocked that are not |
| 4 | **Answered decisions stay open.** The answer is in a note; agents were told never to tick a person's task | ≈18 of 77 | Treats it as undecided | Is asked again |
| 5 | **"Not now" can't be told from "not yet decided"** | ≈9 of those | As above | The queue never shrinks |
| 6 | **The real wait is only in the notes** ("wait for a full month of data") | ≈10 | Starts work it can't finish | Sees false choices |

### The words don't say what to do

| | Problem | Seen |
| --- | --- | --- |
| 7 | **Titles that mean nothing alone.** `next`, commits and boards show little else | 13 tasks called "Owner's steps (see notes)" |
| 8 | **No name**, so nothing can refer to the task | 40 open tasks |
| 9 | **No way to tell when it is done** | ≈92% of open tasks without parts; 344 of 780 have no notes |
| 10 | **Notes that became logs**: request, decisions, progress and evidence run together | 52,600 words on finished tasks, 18,600 on open ones |
| 11 | **Text eaten by the shell.** `--note "Set $300/year"` stores "Set /year" | 2 notes |
| 12 | **Rules that differ by repository**: two hand work out through todospace.org, one archives elsewhere | 38 lists, over 20 versions of the rules |

## What was decided

By the owner, 2026-12-27:

- todospace.org is to replace these files as the place work is handed out. The files stay as
  the readable copy, so they must still tell the truth.
- An agent may tick a decision task when the owner answers it in a session, quoting the answer.
- "Not now" is recorded as a `start:` date or something to wait for, and tasks that say it only
  in words are flagged.
- A view of the owner's work across repositories is wanted.

## What was fixed

The tools were tried on the same 38 lists, also on 2026-12-27.

| | Before | After |
| --- | --- | --- |
| States that mislead (`audit`) | 113 | 1, in a list someone else was editing |
| Words that don't say what to do (`audit --all`) | 64 | 6 long notes |
| Tasks marked in progress | 118 | 67 |
| Tasks ready for the owner (`agenda`) | 286 | 255 |

- 30 outside tasks were ticked by `audit --fix`, once each list said where the others were.
- 4 decisions already answered were ticked. 10 that had no named time or event to wait for
  were put off until 2027-03-27, a date chosen only so they come back; change any with `defer`.
- `agenda` showed something no single list did: forming the company, one task in hashbin.org,
  holds up 12 tasks in four repositories.
- Rehearsing every edit on copies first, then comparing, found no surprises in the real lists.
- The rules were wrong at first in ways only real lists showed: product features that "wait",
  parts of different tasks sharing a title, and a finished outside part taken for finished work.

### Since then, 2026-12-28

- v0.2.0 has the tools. Every repository that names a version uses it.
- `audit --all` finds nothing in the 38 lists. The six long notes were cut to what is left; what
  was cut is kept in each repository (`todo/task_notes.md`, or a document for binfire).
- The owner kept 2027-03-27 for the ten decisions put off.
- homecheck and the two `dba-template-…` repositories have no list, by the owner's choice.

## Tools considered

| Tool | Solves | Verdict |
| --- | --- | --- |
| `audit`: find misleading tasks across lists | 2–8, 10, 11 | **Built** |
| `audit --fix`: tick outside tasks whose original is finished | 3 | **Built.** The only fix safe to make unasked: the other list is the evidence |
| `agenda --who NAME`: one person's work, ranked by what it frees | 1 | **Built** |
| `defer`: put off until a date or another task | 5, 6 | **Built** |
| Rules: tick answered decisions, `[/]` means now, single quotes | 2, 4, 11 | **Adopted** |
| Flag tasks that don't say when they are done | 9 | Tried and dropped: it fired on 603 of 780 tasks, and matching words can't tell a real finish condition from a passing mention. Better asked for when a task is added |
| Rank `next` by what a task frees | 1 | Not yet. Some lists say to take tasks in file order, and todospace.org will do the ordering |
| `after:other-repo.task` | 3 | Not needed so far: an `#external` task that names the other one, plus `audit --fix`, does it without new syntax |
| Shorten long notes automatically | 10 | No. What to keep is a judgement; `audit --all` lists them |
| The same checks in todospace.org | 3, 4, 5, 6 | **Proposed** in its own list: ^outside-done, ^answered-decisions and ^waits-in-words. Idle claims need nothing there, since a worker's hold on a task expires |

## `audit`

```sh
node scripts/tasklines.mjs audit ..          # states that mislead, in every repository here
node scripts/tasklines.mjs audit --all ..    # and words that don't say what to do
node scripts/tasklines.mjs audit --fix ..    # tick what is finished in the other list
```

It exits 1 if a state misleads. It is for reading, not for CI: most rules match words, so they
can be wrong. Rules are in [`src/audit/index.js`](../src/audit/index.js).

| Rule | Finds | Put right by |
| --- | --- | --- |
| `upstream-done` | An outside task whose original is finished | `audit --fix` |
| `no-list` | An outside task naming one elsewhere, with nothing to say where | Declaring the resource: `- @kit The kit, in ../kit` |
| `decided` | A decision with an answer in its notes | `done`, or a note with `Left:` and what is still to decide |
| `not-now` | Work put off only in words | `defer` |
| `hidden-wait` | A wait only in the notes | `after:`, `start:` or an `#external` task |
| `parts-done` | An open task whose parts are all finished | `done`, or a part for what is left |
| `unclaimed`, `parked` | `[/]` that nobody has, or untouched for 7 days in git | `release` |
| `damaged` | A note the shell seems to have cut | Retyping it, in single quotes |
| `vague-title`, `no-name`, `long-notes` | Words that don't say what to do | Editing |

### How an outside task finds its original

An `#external` task names the other task in its title or notes, and is assigned to a resource
whose line says where its list is. If it names several, it waits for them all. Archives
(`TASKS-done.md`, `done/*.md`) are read too.

```markdown
- @kit The kit, in ../kit

- [ ] The kit releases reports (its ^reports) ^kit-reports who:kit #external
- [ ] Add reports after:kit-reports
```

## `agenda`

```sh
node scripts/tasklines.mjs agenda --who curt ..
```

Lists what one person can do now, grouped as decisions, legal and business, review, setup and
other. In each group, tasks that hold up the most open work come first, counting work in other
repositories that waits through an `#external` task. `--limit` sets how many each group shows.
