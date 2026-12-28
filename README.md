# Todo

Todo lists you write as text and share as links. A buildless, single-page
editor; the whole list travels in its link. Built on
[Fragment Kit](https://github.com/curtcox/Tools-for-pages-with-state-in-URL-fragments)
v0.12.1.

**Live: <https://curtcox.github.io/todo/>**. [Examples](https://curtcox.github.io/todo/gallery.html).
See [the plan](PLAN.md).

- [Formats](docs/formats/README.md): Tasklines (the native format), GitHub checklists,
  Obsidian Tasks, todo.txt, Org-mode, TaskPaper, [x]it!,
  iCalendar and Mermaid, and converting between them
- [Named lists](docs/named-lists.md): save `/groceries` on one device, load it on
  another, and share it with people; changes made in two places are combined
- [Reporting a problem](docs/problem-reports.md): from the menu or beside an error, signed in or
  not; nothing is sent until you have seen it and choose to send it
- [Asking an AI](docs/ai.md): optional, with your own chat or account
- [Links](docs/url-format.md): what a link contains
- [Problems in task lists](docs/task-problems.md): what goes wrong in lists that agents
  and people share, and the tools that find and fix it.
- [Tracking agent work](docs/agent-tracking.md): an evaluation of Tasklines files
  for development done by coding agents

## Run locally

Requires Node 22.12 or newer. No build step.

```sh
npm ci
npm run dev
```

Open <http://127.0.0.1:4180/>. The workspace tabs show **Source**, **Tasks** or
**Split**; **Full screen** is in the toolbar or under **More**.

## Verify

```sh
npm test
npm run check
npx playwright install chromium firefox webkit
npm run test:browser
npm run test:contracts   # with npm run dev running
npm run test:reference   # parsers against reference tools; see docs/reference-tools.md
```

After changing public files, run `npm run gallery` (with `npm run dev` running)
and then `npm run offline`.

## Checking task lists in files

Check task lists kept as files, such as a repository's `TASKS.md`, from the
command line (see [Tracking agent work](docs/agent-tracking.md#1-a-check-command)):

```sh
node scripts/tasklines.mjs check TASKS.md
node scripts/tasklines.mjs next --who claude
node scripts/tasklines.mjs show some-task
node scripts/tasklines.mjs link --layout board
node scripts/tasklines.mjs start some-task --who claude
node scripts/tasklines.mjs done some-task --note "Merged in abc123"
node scripts/tasklines.mjs defer some-task --until 2027-03-01 --note 'Not now'
node scripts/tasklines.mjs audit ..                # misleading tasks in every repository here
node scripts/tasklines.mjs agenda --who curt ..    # what curt can do, what matters most first
node scripts/tasklines.mjs archive --all --before 2026-12-01
```

Other repositories install it from GitHub, pinned to a release tag, and run it as `tasklines`
(see [In another repository](docs/agent-tracking.md#in-another-repository);
[Converting a repository to Tasklines](docs/adopting-tasklines.md) is the full procedure):

```sh
npm install --save-dev github:curtcox/todo#v0.1.0
npx tasklines next --who claude
```

## License

MIT. Vendored code keeps its own licenses.
