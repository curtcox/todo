# Todo

Todo lists you write as text and share as links. A buildless, single-page
editor; the whole list travels in its link. Built on
[Fragment Kit](https://github.com/curtcox/Tools-for-pages-with-state-in-URL-fragments)
v0.8.1.

Status: **phase 1 of [the plan](PLAN.md)**. Editing, sharing, QR codes, drafts,
the document library, HashBin loading, offline use and the gallery work. Lists
are shown as plain text; reading them as tasks comes next. Saving to HashBin
needs a client ID (`hashbinClientId` in `app-config.json`).

- [Tasklines](docs/formats/tasklines.md): the native format
- [Links](docs/url-format.md): what a link contains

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
```

After changing public files, run `npm run gallery` (with `npm run dev` running)
and then `npm run offline`.

## License

MIT. Vendored code keeps its own licenses.
