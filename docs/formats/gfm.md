# GitHub checklists

Markdown task lists, as GitHub shows them.

```markdown
- [x] Choose the site id:site
- [ ] Lay the foundation after:site due:2027-03-14
  - [ ] Pour the slab
```

- `[ ]` is open and `[x]` is done. Other boxes are not tasks on GitHub, so they
  are not here either.
- A task indented two or more spaces under another is part of it.
- GitHub's lists have no dates or dependencies. The fields shown are this app's
  extensions, written at the end of a line, with `id:` naming a task. GitHub
  shows them as text.

Ticking a task changes only its box: no completion date is written.

A list with extension fields but no `id:` is detected as Tasklines, which reads
it the same way.
