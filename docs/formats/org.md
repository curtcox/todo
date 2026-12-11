# Org-mode

A subset of [Org](https://orgmode.org/org.html), as Emacs reads it.

```org
#+TITLE: Garden workshop
#+TODO: TODO STARTED | DONE CANCELLED
* Build
** TODO Lay the foundation                                         :outdoors:
   DEADLINE: <2027-03-14 Sun> SCHEDULED: <2027-03-01 Mon>
   :PROPERTIES:
   :ID: base
   :BLOCKER: ids(site)
   :Effort: 6:00
   :END:
   - [X] Level the ground
   - [ ] Pour the slab
```

| Read | As |
| --- | --- |
| Headline with a TODO keyword | Task, part of the nearest task above it |
| Headline without one | Section |
| `- [ ]` `- [X]` `- [-]` | Task: open, done, in progress |
| `#+TODO:` | The file's keywords. `CANCELLED` and `STARTED`, `DOING` or `IN-PROGRESS` also set the state |
| `[#A]`, `:tags:` | Priority and tags |
| `DEADLINE`, `SCHEDULED`, `CLOSED` | Due, start and completion dates |
| `+1w` in a date | Repeats (shown only) |
| `:ID:` or `:CUSTOM_ID:`; `:BLOCKER: ids(a b)` | Name, and what the task depends on |
| `:ORDERED: t` | Each part waits for the one before |
| `:Effort:` | Estimate |
| `:NEEDS:` `:GIVES:` `:WHO:` `:IMAGE:` | This app's extensions, with commas between items |
| `[[https://….png]]` | A picture |

As in Org, dates count only on the line right after the headline, and
properties only right after that.

Not supported: inherited properties and `#+FILETAGS`, other forms of `BLOCKER`,
date ranges, clocked time, and keywords set in your Emacs configuration rather
than in the file. `COMMENT` headlines, drawers and blocks are skipped.

Ticking a headline sets the first done keyword and adds `CLOSED:`; unticking
sets the first open keyword and removes it. Counts such as `[1/2]` are not
updated. Checkboxes cannot have dates.
