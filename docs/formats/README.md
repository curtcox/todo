# Formats compared

Every format is drawn by the same views. **Format: Auto** detects the format;
pick one to override it.

| | [Tasklines](tasklines.md) | [GitHub checklist](gfm.md) | [Obsidian Tasks](obsidian.md) | [todo.txt](todotxt.md) |
| --- | --- | --- | --- | --- |
| **Done** | `[x]` | `[x]` | `[x]` | `x ` prefix |
| **Done date** | `done:` | `done:` † | ✅ | After the `x` |
| **Due** | `due:` | `due:` † | 📅 | `due:` |
| **Start** | `start:` | `start:` † | 🛫, else ⏳ | `t:` |
| **Parts** | Indent | Indent | Indent | `p:` (topydo) |
| **Depends on** | `after:` | `after:` † | ⛔ | `after:` † |
| **Name** | `^id` | `id:` † | 🆔 | `id:` |
| **Needs / gives** | `needs:` `gives:` | † | † | † |
| **People, availability** | `- @name` | No | No | No |
| **Images** | `![alt](url)` | `![alt](url)` | `![alt](url)` | `img:url` † |

† This app's extension. Other programs show it as ordinary text.

The extension fields mean the same everywhere; they are described under
[Tasklines](tasklines.md#task-fields).

## Editing in the Tasks panel

Ticking a task or setting a due date makes the smallest possible change to the
source, as one step you can undo. The result is read again first, and the edit
is refused if any other task would change. Where the format has a completion
date, ticking writes today's and unticking removes it. Repeating tasks cannot
be ticked there yet.
