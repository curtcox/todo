# Reference tools

[PLAN.md §10](../PLAN.md#10-testing) calls for checking each parser against the
format's own reference tool in CI, where one exists. This records which of them
run headlessly, how, and what they agreed on when tried on the gallery examples.
Checked on 2026-12-11.

**All five run headlessly.** Each reads a list and prints what it found, with no
display, account or network once installed, in about a second.

| Format | Tool | Version tried | Driven by | Installed with | Agrees on the example |
| --- | --- | --- | --- | --- | --- |
| Org | Emacs `org-mode` | Emacs 31.1, Org 9.8.7 | `emacs -Q --batch --eval` | The system's Emacs (`apt-get install emacs-nox`) | Yes: [org-reference.test.js](../tests/unit/org-reference.test.js) |
| todo.txt | [topydo](https://github.com/topydo/topydo) | 0.16 | Its Python library, not its CLI (which prints relative dates) | `uv run --with topydo==0.16` | Yes: 8 of 8 tasks |
| GitHub checklists | [cmark-gfm](https://github.com/github/cmark-gfm) | 0.29.0.gfm.2, through `cmarkgfm` 2025.10.22 | Its `tasklist` extension's HTML, read with Python's HTML parser | `uv run --with cmarkgfm==2025.10.22` | Yes: 8 of 8 tasks |
| iCalendar | Python [icalendar](https://github.com/collective/icalendar) | 7.3.3 | Its library | `uv run --with icalendar==7.3.3` | Yes: 8 of 8 tasks |
| Mermaid Gantt | [Mermaid](https://github.com/mermaid-js/mermaid) | 11.17.2 | `mermaidAPI.getDiagramFromText` in headless Chromium, through the Playwright the browser tests use | `npm install mermaid@11.17.2` | Yes, once milestones are mapped (below) |

## Tests

`npm run test:reference` compares Todo with each tool, on a sample of awkward
cases and on the gallery examples, before and after quick edits. Each test is
skipped, saying why, when its tool cannot be run: without `uv`, or without
Mermaid installed (`npm install --no-save mermaid@11.17.2`, or `MERMAID_JS`
naming its `dist/mermaid.min.js`). The Org test stays in `npm test`, skipped
without Emacs.

| Tool | Compares |
| --- | --- |
| topydo | Done, priority, due, start, completion and creation dates, line by line |
| cmark-gfm | Which list items are tasks, whether each is ticked, and the start of its text |
| icalendar | UID, summary, done, due, start and completion date of each VTODO |
| Mermaid | Title, done, active, and start date (a milestone's one date as its due date) |

Writing them found one real difference, now fixed: a list marker indented four
or more columns past where its container's text starts (four at the top level,
where a tab counts as four) is code on GitHub, but Todo read it as a task. The
other, Mermaid's `excludes`, was already documented and reported; the samples
leave it out, and a test checks that it is reported.

## Readers

The readers for the four new tools are in [tests/reference/](../tests/reference/).
Each takes a list on standard input and prints JSON:

```sh
uv run --no-project --with topydo==0.16 python -I tests/reference/topydo-read.py < list.txt
uv run --no-project --with icalendar==7.3.3 python -I tests/reference/ical-read.py < list.ics
uv run --no-project --with cmarkgfm==2025.10.22 python -I tests/reference/gfm-read.py < list.md
node tests/reference/mermaid-read.mjs path/to/mermaid/dist/mermaid.min.js < chart.mmd
```

`uv` fetches the pinned package into its cache and runs it in a throwaway
environment, so nothing is installed globally.

## Notes per tool

- **Emacs** is already used: the Org reference test runs wherever `emacs` is on
  the path and is skipped elsewhere. CI does not have it yet.
- **topydo**'s `ls -F` format codes give dates relative to today ("in 3
  months"), so the reader uses `topydo.lib.Todo` for exact dates. It reads one
  line at a time, as Todo does; topydo's list-wide behaviour (`p:` making a
  parent wait) would need its `TodoList` too.
- **cmark-gfm**: the `cmarkgfm` binding exposes only the HTML renderer, not
  cmark-gfm's XML one. Task items are marked by a fixed
  `<input type="checkbox" disabled="" />`, so reading them with an HTML parser
  is reliable. On Ubuntu, `apt-get install cmark-gfm` gives the command line,
  whose `-e tasklist -t xml` output would be more direct (not tried here).
- **icalendar** reads every VTODO field Todo uses: summary, status, due, start,
  completed, UID and RELATED-TO.
- **Mermaid** needs a DOM and cannot run in Node alone; `mermaid-cli` would
  download its own Chromium. Loading `mermaid.min.js` into Playwright's
  Chromium avoids that, and CI already installs Playwright's browsers. Mermaid
  gives a milestone equal start and end dates, and Todo reads that date as the
  milestone's due date, so a comparison maps one to the other. Dates computed
  from `after` agreed.

## In CI

The `reference` job in [.github/workflows/test.yml](../.github/workflows/test.yml)
runs `npm run test:reference` on every pull request and before every deploy. It
installs `uv` (`astral-sh/setup-uv`), `emacs-nox` from apt, Playwright's
Chromium, and Mermaid into a folder of its own, outside the app's
`node_modules`. It sets `REFERENCE_TOOLS=required`, so a tool that is missing
fails the job instead of skipping its tests; set it locally to check the same.
`npm run test:reference` includes the Org test, which `npm test` also runs.
