# Obsidian Tasks

Checklists for the [Obsidian Tasks](https://publish.obsidian.md/tasks) plugin.

```markdown
- [x] Choose the site 🆔 site ✅ 2027-02-20
- [ ] Lay the foundation ⛔ site ⏫ 📅 2027-03-14
```

| Read | As |
| --- | --- |
| 📅 | Due date |
| 🛫, or ⏳ without one | Start date |
| ✅ ➕ | Done and created dates |
| 🔺 ⏫ 🔼 🔽 ⏬ | Priority |
| 🆔 ⛔ | Name, and what the task depends on |
| 🔁 | Repeats (shown only) |
| ❌ 🏁 and `^block` links | Accepted, not shown |
| `[/]` `[-]` | In progress, cancelled |

Nested tasks count as parts of the task above, though the plugin itself gives
nesting no meaning.

Not supported: Dataview fields (`[due:: …]`), custom statuses, and query blocks.
This app's fields (`needs:`, `who:`, …) work at the end of a line too, but the
plugin stops reading its own emoji at the first word it does not know.
