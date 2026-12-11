# Mermaid Gantt

[Mermaid Gantt charts](https://mermaid.js.org/syntax/gantt.html).

```text
gantt
    title Newsletter launch
    dateFormat YYYY-MM-DD
    section Publish
    Write issue one :active, write, 2027-02-22, 2027-03-11
    Test send :test, after write, 5d
```

| Read | As |
| --- | --- |
| `title`, `section` | Title and sections |
| `done` `active` | Done, in progress |
| `crit` | High priority |
| `milestone` | A tag; the task is due at its start |
| A start date, or the end of the tasks after `after` | Start date |
| An end date, a length such as `3d`, or `until` | Due date |
| `after a b` | What the task waits for |

Mermaid counts an end date as the moment the day begins, so a task ending
`2027-03-11` is due on the 10th, unless the chart says `inclusiveEndDates`.

Not supported: date formats other than `YYYY-MM-DD`, `excludes` (reported, and
ignored), `click`, and display settings.

Ticking a task adds `done`. Changing a due date replaces the end date or
length. That is refused when it would move other tasks, and a task's end
cannot be removed.
