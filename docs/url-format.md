# Links

A Todo link carries the whole list. Nothing is stored on a server unless you
choose **Save** to HashBin or save a [named list](named-lists.md).

| Form | Meaning |
| --- | --- |
| `#v1.<payload>` | The document, compressed with lz-string. Made by the app. |
| `#<CID>` | A document saved to HashBin, checked against its content ID. |
| `#n1.<name>` | A [named list](named-lists.md) on the reader's own account. Asks before loading. |
| `#n1.<name>~<invitation>` | An invitation to one. The code that goes with it is never in the link. |
| `?example=<id>` | A gallery example; the address then becomes its `#v1.` link. |
| `?view=source` / `?view=tasks` | Show one panel. Without it, both (Split). |

A bad link shows an error and leaves the current list alone.

`node scripts/tasklines.mjs link FILE` makes a `#v1.` link from a file, with
`--layout`, `--show` and `--view` (see [Tracking agent work](agent-tracking.md#7-viewing-in-the-app)).

The payload is either the source text as a JSON string (when every setting is
at its default), or a document with these settings under `todo`:

| Setting | Values | Meaning |
| --- | --- | --- |
| `format` | `auto`, `tasklines`, `gfm`, `obsidian`, `todotxt`, `org`, `taskpaper`, `xit`, `ical`, `mermaid` | The list's format; `auto` detects it |
| `layout` | `outline`, `board`, `agenda`, `calendar`, `gantt`, `graph`, `capabilities`, `workload`, `progress` | How it is drawn |
| `show` | `all`, `todo`, `done` | Which tasks are shown |
| `today` | `YYYY-MM-DD` or `null` | The date to treat as today; `null` is the real one |
| `weekStart` | `1` (Monday), `0` (Sunday) | First day of the week |
