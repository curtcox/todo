# TaskPaper

[TaskPaper](https://guide.taskpaper.com/getting-started/): projects, tasks, notes and tags.

```text
Garden workshop:
	- Choose the site @id(site) @done(2027-02-20)
	- Lay the foundation @after(site) @due(2027-03-14)
		- Pour the slab
		A note about the foundation.
```

| Read | As |
| --- | --- |
| `- Task` | A task. One indented under another is part of it |
| `Project:` at the top level | Section |
| `Project:` elsewhere, or with tags | A task that waits for its parts |
| Any other line | A note on the task above it |
| `@done` `@done(date)` | Done |
| `@due(date)`, `@start(date)` or `@defer(date)` | Due and start dates |
| `@priority(1)` | Priority |
| `@cancelled` | Cancelled |
| `@id` `@after` `@needs` `@gives` `@who` `@est` `@img` `@every` | This app's extensions, such as `@after(a,b)` |
| Any other tag | Shown as a tag |

TaskPaper gives only `@done` a built-in meaning; the date tags are common habits.
Dates must be written like `2027-03-14`. A time may follow, and is ignored.

Ticking a task adds `@done(today)`; unticking removes it.
