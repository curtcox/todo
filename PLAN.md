# Todo: development plan

A buildless, single-page editor that renders textual todo lists, the way
[Sheets](https://github.com/curtcox/sheets) does for calculation formats. You
write a list in any of several formats and see it many ways: outline, board,
agenda, Gantt, dependency graph and more. The whole list travels in its link.
It is built on
[Fragment Kit](https://github.com/curtcox/Tools-for-pages-with-state-in-URL-fragments)
and follows its [PRINCIPLES.md](https://github.com/curtcox/Tools-for-pages-with-state-in-URL-fragments/blob/main/PRINCIPLES.md).

Status: **all phases built**, live at <https://curtcox.github.io/todo/>. Owner decisions and open questions are in §11.

## 1. Goals

Every format maps to one task model, and every view draws that model:

| To track | Model | Where you see it |
| --- | --- | --- |
| Stuff to do | Tasks and their status | Outline, Board |
| Completion dates | `done` date | Progress, Calendar |
| Due dates | `due` date | Agenda, Calendar, Gantt |
| Whole–part | Parent/child tree | Outline with roll-up progress |
| Dependencies | Typed edges between tasks | Graph, Gantt |
| Capabilities | What tasks need and provide, and what people can do | Capabilities |
| Availabilities | When people and resources are free | Workload |

Also in scope:

- Images from URLs on tasks, people and resources, in every format.
- Quick edits in the rendered view: check a task off, change a due date.
- Conversion between formats, with a report of what is lost.
- A gallery of examples.
- All standard Fragment Kit app features (§8).

**Not in v1:** automatic scheduling or assignment, structural editing in the
rendered view (add, move, link, drag), accounts, live sync with other todo
apps, and reminders that fire.

## 2. Starting point: the calendar app

[calendar](https://github.com/curtcox/calendar) already does most of this for
calendar formats, on Fragment Kit v0.12.1: several text formats feed one model,
which feeds several views, with image marks, conversion with loss reports, Ace
modes, a gallery and CI. It is a closer match than Sheets, so Todo starts from
its structure.

| Reused nearly as is | Adapted | New |
| --- | --- | --- |
| Kit wiring, CI, staging, offline, size checks | Document type, format registry, pipeline | Task model and analysis (§3) |
| Worker client (abort and deadline) | Editor modes, convert dialog | Todo parsers and the Tasklines format (§4–5) |
| DOM builder (text only, no `innerHTML`) | Month and agenda views | Outline, Board, Gantt, Graph, Capabilities, Workload, Progress |
| Image URL rules | iCalendar parsing (ical.js), for VTODO | Quick edits (§6) |

```
index.html  gallery.html
src/app.js, config.js, document.js     wiring and the document type
src/formats/<id>/{parse,edit,serialize}.js   one folder per format; registry.js detects
src/model/task.js                      the task model and its validation
src/model/states.js                    every status and state, and the words for them
src/analyze/                           states, roll-up, graph, capabilities, availability
src/render/                            one file per view; DOM only through dom.js
src/editor/  src/workers/              Ace and its modes; parsing and analysis off-thread
examples/  docs/formats/  tests/{unit,fixtures,browser}/  vendor/  scripts/
```

Parsers, analysis and serializers never touch the DOM. Views never see source
text. So a new format gets every view, and a new view works for every format.

## 3. Task model and analysis

```js
{
  title,
  tasks: [{
    id, parent, title, notes,
    status,                        // open | active | done | cancelled
    created, start, due, done,     // ISO dates or null
    priority, estimate,            // estimate in hours
    recurrence,                    // shown, not expanded, in v1
    dependsOn: [{ id, type, lag }],  // type: FS | SS | FF | SF (RFC 9253)
    needs: [], gives: [],          // capability names
    assignees: [], tags: [],
    images: [{ url, alt }],
    source: { from, to, line },    // for click-to-source and edits
  }],
  people: [{ id, title, can: [], free: [], away: [], images: [] }],  // resources too
  diagnostics: [{ line, severity, message }],
}
```

Analysis takes the model and `today`, and computes:

- **State.** Finished tasks are *done* or *cancelled*. An unfinished task is
  *blocked* (waiting on a dependency or capability), *not yet started* (start
  date ahead), *in progress*, or *ready*. *Overdue* is a separate flag, so a
  task can be both blocked and overdue.
- **Roll-up.** A parent's progress is the share of its leaf tasks that are
  done, ignoring cancelled ones. A done parent with open children is a warning;
  its status is never changed.
- **Dependencies.** Cycles are errors showing the path, including cycles through
  parents (a child that waits for its own parent). Dangling ids are warnings.
- **Capabilities.** A need is met when someone *can* do it, or a done task
  *gives* it. If only unfinished tasks give it, the task is blocked by them
  (drawn as a dashed edge). If nothing gives it, that is a capability gap.
- **Availability.** Warn, and never change anything, when:
  - the assignee lacks a needed capability;
  - nobody capable is free between now and the due date;
  - an assignee's estimates due by some date exceed their free hours until then.

  Tasks without estimates get only the first two checks. People with no stated
  availability are treated as unknown, never as free or busy.

## 4. Formats

| Wave | Format | Read by | Notes |
| --- | --- | --- | --- |
| 1 | **Tasklines** (new, §5) | markdown-it plus field parser | Covers the whole model |
| 1 | GFM task lists | markdown-it | Nesting is whole–part |
| 1 | Obsidian Tasks | Same parser, emoji fields | 📅 ⏳ 🛫 ➕ ✅ ❌ 🔁 🆔 ⛔ and priorities |
| 1 | todo.txt, with topydo tags | Own | `p:` is whole–part *and* blocks the parent, as in topydo |
| 2 | Org-mode subset | Own | TODO keywords, CLOSED/DEADLINE/SCHEDULED, `:ORDERED:`, `:BLOCKER:` (`ids(...)` form only), Effort, checkboxes |
| 2 | TaskPaper | Own | Projects, tasks, notes, `@tags` |
| 2 | [x]it! | Own | All five checkbox states |
| 3 | iCalendar VTODO | Own, not ical.js: edits need source positions | RELATED-TO, RFC 9253 links, RFC 7953 VAVAILABILITY |
| 3 | Mermaid Gantt subset | Own | `after`, `done`, `active`, `crit`, sections, milestones |
| Not planned | TaskJuggler subset | — | Decided 2026-12-12: Tasklines already covers resources and shifts, and TaskJuggler's value is its scheduler, which Todo would not run. Revisit if someone brings a real `.tjp` file |

Taskwarrior and Makefiles inform the model (urgency and state; prerequisite
syntax) but are not formats here.

### Extensions

Where a format has no native field, these names work in whatever tag syntax it
does have. Native fields win when both are present.

| Meaning | todo.txt, GFM, Obsidian | TaskPaper | [x]it! | Org property | VTODO |
| --- | --- | --- | --- | --- | --- |
| Identity | `id:a` | `@id(a)` | `#id=a` | `:ID:` | `UID` |
| Depends on | `after:a,b` | `@after(a,b)` | `#after="a,b"` | `:BLOCKER:` | `RELATED-TO` |
| Needs / gives | `needs:x` `gives:y` | `@needs(x)` | `#needs=x` | `:NEEDS:` | `X-TODO-NEEDS` |
| Assignee | `who:ana` | `@who(ana)` | `#who=ana` | `:WHO:` | `ATTENDEE` |
| Estimate | `est:3h` | `@est(3h)` | `#est=3h` | `:Effort:` | `ESTIMATED-DURATION` |
| Image | `img:URL`, or `![alt](URL)` in Markdown | `@img(URL)` | `#img="URL"` | `:IMAGE:` or a bare link | `IMAGE` (RFC 7986) |

Declaring people works in Tasklines and, for availability, VTODO. Other formats
can state what tasks need but not who can do it; their guides say so.

Each guide marks which fields are the format's own and which are our
extensions, so nobody mistakes `needs:` for standard todo.txt.

**Detection** order for Auto: VCALENDAR → Mermaid `gantt` → Org headings →
Obsidian emoji fields → Tasklines markers (`^id`, `- @person`) → Markdown
checkboxes → [x]it! checkboxes → TaskPaper projects → todo.txt. A picked format
always overrides it.

## 5. Tasklines: the native format

Settled in [docs/formats/tasklines.md](docs/formats/tasklines.md), which is the
authority; this is a summary. It is **Markdown**,
so it displays sensibly on GitHub and in Obsidian, and an existing checklist is
already a valid document:

```markdown
# Garden workshop

- @ana can:carpentry,wiring free:Mon-Fri/17:00-20:00,Sat away:2027-03-20..2027-03-28
- @ben can:digging free:Sat-Sun ![Ben](https://example.org/ben.jpg)

## Build

- [x] Choose the site ^site done:2027-02-20
- [ ] Lay the foundation ^base after:site needs:digging who:ben est:6h due:2027-03-14
  - [x] Level the ground done:2027-02-27
  - [ ] Pour the slab est:3h ![Plan](https://example.org/slab.png)
- [/] Order the timber ^timber due:2027-03-01
- [ ] Frame the walls after:base,timber needs:carpentry who:ana est:10h
- [ ] Run the cable after:base needs:wiring gives:power who:ana est:4h
- [ ] Install the saw needs:power
```

Here *Install the saw* names no dependency. It is blocked because only an
unfinished task gives `power`.

| Token | Meaning |
| --- | --- |
| `[ ]` `[/]` `[x]` `[-]` | Open, in progress, done, cancelled |
| Indentation | Whole–part; headings are grouping sections, not tasks |
| `^id` | Names a task so others can refer to it |
| `after:a,b` | Finish-to-start; `after:a+2d` adds a lag |
| `due:` `start:` `done:` | ISO dates |
| `needs:` `gives:` `can:` | Capabilities; quote names with spaces: `needs:"tile cutting"` |
| `who:` `est:` | Assignee; estimate (`30m`, `3h`, `2d`, where a day is 8 hours) |
| `free:` `away:` | Weekly availability; absences |
| `![alt](URL)` | Image |

Fields count only at the **end** of a line, so "Meet at 3:00 due:diligence call"
stays a title. Unknown or malformed fields are kept as text with a diagnostic.

## 6. Quick edits

Checking a box or changing a due date in the rendered view changes the source:

1. The format's `edit.js` returns the smallest text replacement.
2. That replacement is parsed, and **refused with a message** unless the target
   task changed as intended and no other task did.
3. It is applied in Ace as one undo step.

Edits made against a stale parse are refused. Where a format has a completion
date, checking off writes today's date and unchecking removes it; where it has
none, only the box changes. Recurring tasks cannot be checked off in v1, since
formats disagree on what should happen next; the control explains why.

## 7. Views

| `layout` | Shows | Answers |
| --- | --- | --- |
| `outline` (default) | Tree, checkboxes, roll-up bars | What is there, and how far along? |
| `board` | Columns by state | What is ready, blocked, done? |
| `agenda` | Overdue, today, this week, later, undated | What should I do next? |
| `calendar` | Month grid of due and completion dates | When? |
| `gantt` | Bars, dependency arrows, today line | In what order? |
| `graph` | Dependency diagram; capability edges dashed | What is holding this up? |
| `capabilities` | People × capabilities, gaps, and what each task unlocks | Who can do it? |
| `workload` | Free hours against assigned work, by person and week | Is there time? |
| `progress` | Completions over time, done/remaining counts | What have we finished? |

- A **Show** filter (all, to do, done) applies to every view.
- Views with missing data say what would fill them ("No due dates yet. Add
  `due:2027-03-01`"), in the current format's syntax.
- Gantt draws only dates the source states. A task lacking one is listed beside
  the chart rather than given an invented date.
- State is never shown by color alone. Graph and Gantt have a text equivalent.
- Graph layout is our own small layered layout (`src/analyze/graph.js`), run in the
  worker. It draws up to 400 linked tasks. It replaces the dagre library first planned.

### Images

Image rules match the calendar app: `https:` only (or small `data:image/`
URLs), `referrerpolicy="no-referrer"`, lazy loading, alt text, and a visible
marker when one fails. They load automatically, so opening a link reveals the
viewer's IP address to the image hosts; the docs say so. Images appear as
thumbnails on outline rows, board cards, agenda items and graph nodes, and open
larger when clicked. Offline copies do not include them.

## 8. Fragment Kit features

Pinned at **v0.12.1**.

- **URL:** `#v1.` state, CID links, `?example=`, drafts never override a link.
- **Screens:** full-screen text, full-screen rendered, split, full-screen
  workspace, phone tabs.
- **Sharing:** Share, short links, QR codes and scanning, HashBin save and load.
- **Named lists:** `/groceries` saved, loaded and shared between devices and accounts
  through HashBin ([named lists](docs/named-lists.md)).
- **Keeping:** local drafts, named document library with history, downloads.
- **Elsewhere:** offline/PWA, bug reports, gallery, optional AI (off by default).

The document type is `todo`:

```js
{ src, todo: { format: 'auto', layout: 'outline', show: 'all', today: null, weekStart: 1 } }
```

`today: null` means the real date. Examples pin it so they and their covers
never drift into "everything is overdue". `?view=source|tasks` picks the
screen, with split as the default.

**Privacy of shared origins:** every app at `curtcox.github.io` shares one
browser origin, so storage and caches use the prefix `todo`.

## 9. Phases

Each phase ends with `check`, unit, contract and browser tests (Chromium,
Firefox, WebKit) passing.

| # | Phase | Done when |
| --- | --- | --- |
| 1 | **Scaffold.** *(Done.)* Kit shell, all §8 features except AI, CI and Pages deployment; MIT license; `AGENTS.md`; Tasklines syntax settled | A plain-text document opens, shares, saves and works offline on the live site |
| 2 | **First slice.** *(Done.)* Task model, Tasklines parser, state analysis, Outline and Board, images | The §5 example renders correctly, with its images and blocked states |
| 3 | **Quick edits.** *(Done.)* Check off and change due dates | Edits undo in one step, and unsafe ones are refused |
| 4 | **Wave 1 formats.** *(Done.)* GFM, Obsidian, todo.txt, each with edits, guide, examples, Ace mode | The same plan in all four formats gives the same model, for the fields each supports |
| 5 | **Dates.** *(Done.)* Agenda, Calendar, Progress | Every wave 1 example renders in each |
| 6 | **Dependencies.** *(Done.)* Graph and Gantt | Cycles, long chains and 200 tasks stay legible and under the worker deadline |
| 7 | **People.** *(Done.)* Capabilities and Workload, with warnings | Each §3 warning has a test and an example |
| 8 | **Wave 2 formats.** *(Done.)* Org, TaskPaper, [x]it! | As phase 4 |
| 9 | **Convert, VTODO, Mermaid.** *(Done.)* Serializers for all formats, loss reports, standalone HTML and print | Every example converts and parses back to the same model, minus reported losses |
| 10 | **Optional AI, polish.** *(Done.)* Ask dialog, accessibility pass, final gallery covers | Reviewed on phone and desktop |

The gallery grows from phase 2. The app is useful from phase 3, and phases 5–7
can be reordered freely.

### Gallery

Every format has at least one example, most of them the same plan for comparison;
one example shows how problems are reported. The showcases planned, one per view
(some were built with other subjects):

- home renovation (graph)
- product launch (Gantt)
- volunteer event with a skills rota (capabilities)
- small team's month (workload)
- thesis (progress)
- learning path, where each course unlocks others (capability unlocking)
- packing list with photos (images)
- the *same plan in every format*, as a side-by-side comparison

Pictures used by gallery examples are hosted in this repository.

## 10. Testing

- **Unit:** each parser, edit and serializer; analysis on hand-built models.
- **Property:** random edits never alter an untargeted task; arbitrary text
  never hangs or crashes a parser.
- **Reference tools in CI**, where one exists: Emacs for Org, topydo for its
  tags, cmark-gfm for GFM, Python `icalendar` for VTODO, Mermaid for Gantt.
  All five run headlessly; see [Reference tools](docs/reference-tools.md).
- **Browser:** kit contracts, plus views, edits, images (including broken and
  blocked URLs), hostile source text, and phone layouts.

### Main risks

| Risk | Response |
| --- | --- |
| A quick edit corrupts someone's list | Re-parse and refuse (§6) |
| Formats × views × edits grows out of hand | One model; formats arrive in waves, each shippable |
| Tasklines overlaps awkwardly with GFM and Obsidian | One shared Markdown parser; a picked format beats detection |
| Large graphs become unreadable | Collapse finished subtrees; focus on one task's neighbors |
| Long lists outgrow a link | The kit offers HashBin; nothing uploads by itself |

## 11. Decisions

Made by the owner:

- **Capabilities** are both skills of people and resources, and abilities that
  finishing a task unlocks.
- **Availability** is shown and checked, with warnings. No automatic scheduling.
- **Syntax:** a new native format, plus documented extensions to existing ones.
- **Editing in the rendered view:** quick edits only.
- **Named lists** (2026-12-19): the owner invites others; each device is approved once;
  changes to different tasks are combined, and clashes wait for a choice.

Defaults chosen here, easy to change:

- Deployed at `https://curtcox.github.io/todo/`, named "Todo", like calendar.
- Images load without a click, like calendar.
- The native format is called Tasklines for now.

The HashBin client ID is registered to the owner, with return URL
`https://curtcox.github.io/todo/`, so saving works only there.
