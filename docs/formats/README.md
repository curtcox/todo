# Formats compared

Every format is drawn by the same views. **Format: Auto** detects the format;
pick one to override it.

| | [Tasklines](tasklines.md) | [GitHub checklist](gfm.md) | [Obsidian Tasks](obsidian.md) | [todo.txt](todotxt.md) | [Org-mode](org.md) | [TaskPaper](taskpaper.md) | [[x]it!](xit.md) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Done** | `[x]` | `[x]` | `[x]` | `x ` prefix | Keyword | `@done` | `[x]` |
| **Done date** | `done:` | `done:` † | ✅ | After the `x` | `CLOSED:` | `@done(…)` | `#done=` † |
| **Due** | `due:` | `due:` † | 📅 | `due:` | `DEADLINE:` | `@due(…)` | `->` |
| **Start** | `start:` | `start:` † | 🛫, else ⏳ | `t:` | `SCHEDULED:` | `@start(…)` | `#start=` † |
| **Parts** | Indent | Indent | Indent | `p:` (topydo) | Headline level | Indent | `#p=` † |
| **Depends on** | `after:` | `after:` † | ⛔ | `after:` † | `:BLOCKER:` | `@after(…)` † | `#after=` † |
| **Name** | `^id` | `id:` † | 🆔 | `id:` | `:ID:` | `@id(…)` † | `#id=` † |
| **Needs / gives** | `needs:` `gives:` | † | † | † | † | † | † |
| **People, availability** | `- @name` | No | No | No | No | No | No |
| **Images** | `![alt](url)` | `![alt](url)` | `![alt](url)` | `img:url` † | `[[url]]` | `@img(…)` † | `#img=` † |

† This app's extension. Other programs show it as ordinary text.

The extension fields mean the same everywhere; they are described under
[Tasklines](tasklines.md#task-fields). Each guide shows how its format spells them.

## Editing in the Tasks panel

Ticking a task or setting a due date makes the smallest possible change to the
source, as one step you can undo. The result is read again first, and the edit
is refused if any other task would change. Where the format has a completion
date, ticking writes today's and unticking removes it. Repeating tasks cannot
be ticked there yet.
