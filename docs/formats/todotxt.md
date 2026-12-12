# todo.txt

[todo.txt](https://github.com/todotxt/todo.txt): one task per line.

```text
(A) 2027-02-01 Order the timber +workshop @phone due:2027-03-01
x 2027-02-20 2027-02-01 Choose the site +workshop id:site
Level the ground p:base
Lay the foundation id:base after:site
```

| Read | As |
| --- | --- |
| `x ` then dates | Done, completion date, creation date |
| `(A)` | Priority |
| `+project` `@context` | Tags |
| `due:` `t:` | Due and start dates |
| `id:` and `p:` | Name, and the task this one is part of |
| `rec:` | Repeats (shown only) |
| `after:` `needs:` `gives:` `who:` `est:` `img:` | This app's extensions |

As in [topydo](https://github.com/topydo/topydo), `p:` also means the parent
waits for its parts. Only the first `p:` on a line counts. Values cannot contain
spaces.

A word anywhere on the line whose key is one or two letters from a field's, and
whose value would suit that field, warns as a likely misspelling: `dur:2027-03-01`
asks whether `due:2027-03-01` was meant. Only fields whose values are checked are
suggested, so other tools' keys such as `h:1` and `uid:42` stay quiet.

Ticking a task adds `x` and today's date, and keeps its priority as `pri:A`;
unticking puts it back.
