# [x]it!

[[x]it!](https://xit.jotaen.net) version 1.1.

```text
Garden workshop
[x] Choose the site #id=site
[ ] ! Lay the foundation -> 2027-W10 #after=site
    This line is part of the task above.
[@] Order the timber -> 2027-03-01

[?] Paint it green or blue?
```

| Read | As |
| --- | --- |
| `[ ]` `[x]` `[@]` `[~]` | Open, done, in progress, cancelled |
| `[?]` | Blocked, waiting for an answer |
| `!`, `!!`, … | Priority |
| `-> 2027-03-14` | Due date. For `2027`, `2027-03`, `2027-W10` or `2027-Q1`, the last day |
| `#tag` `#tag=value` | Tags |
| A line above a group | Section |
| `#id` `#after` `#needs` `#gives` `#who` `#est` `#start` `#done` `#img` | This app's extensions |
| `#p=name` | This app's extension: part of the task with that `#id` |

Put quotes around a value with anything but letters, digits, `-` and `_`:
`#after="a,b"`.

Ticking a task changes only its box. Changing the due date of one with a
period, such as `-> 2027-Q1`, replaces it with a day.
