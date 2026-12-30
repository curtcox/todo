# Tasklines

Tasklines is Todo's own format: a Markdown checklist with short fields at the
end of each line. Any Markdown checklist is already a Tasklines document, and a
Tasklines document still reads well on GitHub or in Obsidian.

```markdown
# Garden workshop

- @ana can:carpentry,wiring free:Mon-Fri/17:00-20:00,Sat away:2027-03-20..2027-03-28
- @ben can:digging free:Sat-Sun

## Build

- [x] Choose the site ^site done:2027-02-20
- [ ] Lay the foundation ^base after:site needs:digging who:ben est:6h due:2027-03-14
  - [x] Level the ground done:2027-02-27
  - [ ] Pour the slab est:3h
- [ ] Run the cable after:base needs:wiring gives:power who:ana
- [ ] Install the saw needs:power
```

## Lines

| Line | Meaning |
| --- | --- |
| `# Heading` | The first level-1 heading is the list's title. Others are sections. |
| `- [ ] Title` | A task. Any Markdown list marker works: `-`, `*`, `+`, `1.` |
| `- @name` | A person or resource, when the item has no checkbox. |
| Indented text under a task | Notes on that task. |
| Anything else | Ordinary Markdown. It is kept, and is not a task. |

A task indented two or more spaces under another is **part of** it. Text inside fenced code blocks is never read as tasks, and as on GitHub, neither is a line indented four or more columns past where the text above it starts (four at the top level, where a tab counts as four): that is code.

## Status

| Box | Status | On GitHub |
| --- | --- | --- |
| `[ ]` | Open | An empty checkbox |
| `[x]` or `[X]` | Done | A ticked checkbox |
| `[/]` | In progress | Shown as text |
| `[-]` | Cancelled | Shown as text |

## Task fields

| Field | Example | Meaning |
| --- | --- | --- |
| `^id` | `^base` | Names the task so others can refer to it |
| `after:` | `after:site,base+2d` | Can start once these tasks finish |
| `due:` `start:` `done:` `created:` | `due:2027-03-14` | Dates |
| `needs:` | `needs:wiring,"tile cutting"` | Capabilities it needs |
| `gives:` | `gives:power` | Capabilities finishing it provides |
| `who:` | `who:ana,ben` | Who it is assigned to |
| `est:` | `est:30m`, `3h`, `2d`, `1w` | Estimate of work |
| `every:` | `every:1w` | Repeats. Shown only; nothing is scheduled, but the [command line](../agent-tracking.md)'s `next` lists it again when due, and its `done` renews it |
| `ref:` | `ref:https://example.org/issues/12,62b0528` | Optional evidence for the task, such as an issue, pull request or commit |
| `!high` `!low` | `!high` | Priority |
| `#tag` | `#garden` | Tag |
| `![alt](https://…)` | `![Plan](https://example.org/plan.png)` | Image |

## People and resources

| Field | Example | Meaning |
| --- | --- | --- |
| `can:` | `can:carpentry,wiring` | Capabilities they have |
| `free:` | `free:Mon-Fri/17:00-20:00,Sat` | Weekly hours they have |
| `away:` | `away:2027-03-20..2027-03-28,2027-04-05` | Dates they do not |

Text after the name is a description: `- @saw The big table saw can:ripping`.

## Rules

**Fields go at the end of the line.** Reading from the right, words are fields
until the first one that is not. Everything before that is the title, so this
task's title is *Review the due:diligence report*:

```markdown
- [ ] Review the due:diligence report due:2027-03-14
```

A field may also go on an indented line of its own, if every word on that line
is a field:

```markdown
- [ ] Lay the foundation
  ^base after:site needs:digging
  ![Plan](https://example.org/slab.png)
```

To keep a trailing word as text, put a backslash before its colon or first
symbol: `due\:diligence`, `\#1`, `\^top`. Images may appear anywhere in the title.

**Bad values warn and change nothing.** `due:tomorrow` stays in the title and
is reported as a problem. Unknown words such as `color:red` are just text.

Because reading stops at the first word that is not a field, a mistake there
also turns the fields before it into title text. Both are reported:

```markdown
- [ ] Publish ^pub afer:base
```

warns that `afer:base` is not a field (*did you mean `after:base`?*), and that
`^pub` is read as text because fields stop there. A word at the end of a title
warns as a likely misspelling when its name is one or two letters from a field's
and its value would suit that field. Escape it to keep it as text.

**Names** (`^id`, `@name`) start with a letter and contain letters, digits, `_`
and `-`. They are case-sensitive and must be unique; a repeated one is an error.

**Capabilities** ignore case. Put names containing spaces in double quotes.

**Repeated fields.** Fields that take a list (`after`, `needs`, `gives`, `who`,
`can`, `free`, `away`, `ref`) add together. For the rest, the first counts and the
others warn.

**Evidence references** accept HTTP or HTTPS URLs and 7–64 hexadecimal commit
IDs. Quote a URL that contains a comma. The outline, board and agenda show URLs
as links and commit IDs as text. A task can omit the field even when done.

**Dates** are `YYYY-MM-DD`. A due date includes that whole day.

**Lags.** `after:base+2d` waits two calendar days after *base* finishes; `d` and
`w` are allowed.

**Estimates** count working time: a day is 8 hours and a week is 5 days.

**Availability.** Days are `Mon` to `Sun`, single or as ranges, each optionally
followed by `/HH:MM-HH:MM`; a day without times counts as 8 hours. List a day
twice for a split shift: `free:Mon/09:00-12:00,Mon/13:00-17:00`. Times have no
time zone. Someone with no `free:` has *unknown* availability, which is not the
same as always free.

**Dependencies include parts.** A task is finished when its own box is ticked.
Waiting on a task means waiting on that box, whatever its parts say; a ticked
task with open parts is reported. A cancelled task holds nothing up, and parts
cannot start until everything their parent waits for is done. A task cannot wait on its own parent.
