# Formats compared

Every format is drawn by the same views. **Format: Auto** detects the format;
pick one to override it.

| | [Tasklines](tasklines.md) | [GitHub checklist](gfm.md) | [Obsidian Tasks](obsidian.md) | [todo.txt](todotxt.md) | [Org-mode](org.md) | [TaskPaper](taskpaper.md) | [[x]it!](xit.md) | [iCalendar](ical.md) | [Mermaid](mermaid.md) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Done** | `[x]` | `[x]` | `[x]` | `x ` prefix | Keyword | `@done` | `[x]` | `STATUS` | `done` |
| **Done date** | `done:` | `done:` † | ✅ | After the `x` | `CLOSED:` | `@done(…)` | `#done=` † | `COMPLETED` | No |
| **Due** | `due:` | `due:` † | 📅 | `due:` | `DEADLINE:` | `@due(…)` | `->` | `DUE` | End date |
| **Start** | `start:` | `start:` † | 🛫, else ⏳ | `t:` | `SCHEDULED:` | `@start(…)` | `#start=` † | `DTSTART` | Start date |
| **Parts** | Indent | Indent | Indent | `p:` (topydo) | Headline level | Indent | `#p=` † | `RELATED-TO` | No |
| **Depends on** | `after:` | `after:` † | ⛔ | `after:` † | `:BLOCKER:` | `@after(…)` † | `#after=` † | `RELATED-TO` | `after` |
| **Name** | `^id` | `id:` † | 🆔 | `id:` | `:ID:` | `@id(…)` † | `#id=` † | `UID` | ID |
| **Needs / gives** | `needs:` `gives:` | † | † | † | † | † | † | † | No |
| **People, availability** | `- @name` | No | No | No | No | No | No | Availability | No |
| **Images** | `![alt](url)` | `![alt](url)` | `![alt](url)` | `img:url` † | `[[url]]` | `@img(…)` † | `#img=` † | `IMAGE` | No |

† This app's extension. Other programs show it as ordinary text.

The extension fields mean the same everywhere; they are described under
[Tasklines](tasklines.md#task-fields). Each guide shows how its format spells them.

## Editing in the Tasks panel

Ticking a task or setting a due date makes the smallest possible change to the
source, as one step you can undo. The result is read again first, and the edit
is refused if any other task would change. Where the format has a completion
date, ticking writes today's and unticking removes it. Repeating tasks cannot
be ticked there yet.

## Converting

**More → Convert…** rewrites the list in another format. The app reads the
result back and compares it with the original, so whatever was lost or changed
is listed before you replace the source or download a file. Replacing can be
undone. Comments, and text that is not part of a task, are not carried over.

Tasklines and iCalendar hold everything. Mermaid holds the least: it needs a
start and end date for every task, so it makes up any that are missing.
