# Todo: work

The work list for this repository, in [Tasklines](docs/formats/tasklines.md).
Agents: see "Work tracking" in [AGENTS.md](AGENTS.md). Check it with
`node scripts/tasklines.mjs check --strict`.

- @curt Owner can:decide,review,release,secrets
- @claude Coding agent can:js,tests,docs
- @fragment-kit The kit this app is built on, from its own repository

## Tracking agent work

- [x] Evaluate Tasklines for agent work ^evaluate done:2026-12-11
  See docs/agent-tracking.md.
- [x] Warn on misspelled and hidden fields ^near-miss after:evaluate done:2026-12-11
- [x] Add the check command ^check after:evaluate done:2026-12-11
- [x] Add next and show ^next after:check done:2026-12-11
- [x] Add verified edit commands ^edits after:next done:2026-12-11
- [x] Adopt TASKS.md, the agent rules and hooks here ^adopt after:edits who:claude done:2026-12-11
  TASKS.md, AGENTS.md Work tracking, .claude/settings.json hooks (SessionStart next, PostToolUse check), npm run check runs check --strict; hooks pipe-tested, all checks pass
- [ ] Review the agent rules after a few weeks of use ^review after:adopt needs:decide who:curt
  Did claims, notes and evidence help? What was edited by hand, and why?
- [ ] Decide on a ref: field for issue, PR and commit links ^ref-field after:review needs:decide who:curt
- [ ] Decide whether cross-file names are needed ^cross-file after:review needs:decide who:curt
- [x] Decide where the command line lives ^cli-home needs:decide who:curt done:2026-12-12
  Here, run from a checkout, or a package other repositories can install.
  curt chose: stay here, installable from GitHub with npx github:curtcox/todo#<tag>; npm publishing later if needed
- [x] Near-miss warnings for todo.txt fields ^todotxt-near-miss needs:js who:claude done:2026-12-11
  todo.txt uses the same key:value words but its own reader.
  nearMiss moved to src/formats/fields.js; todo.txt suggests only checked fields; tests in tasklines.test.js; workshop example stays clean
- [x] List repeating tasks that are due again in next ^repeat-due needs:js who:claude done:2026-12-11
  A task with every: whose last done: is older than its interval.
  dueAgain() and next/show in scripts/tasklines.mjs; tests in tasklines-cli.test.js; docs in agent-tracking.md and tasklines.md
- [x] A link command that opens a list in the app ^link-command needs:js who:claude done:2026-12-11
  Prints a #v1. link with a chosen layout; see docs/url-format.md.
  link in scripts/tasklines.mjs via src/config.js urlState.build; round-trip test in tasklines-cli.test.js; opened board link in the app on the dev server
- [x] Let done renew a repeating task ^repeat-renew needs:js who:claude done:2026-12-11
  src/edit refuses to tick repeating tasks; for Tasklines, renewing could set done: to today and keep [x].
  renew edit kind in src/edit (Tasklines only, re-read checks done today); done renews repeating tasks; tests in edit.test.js and tasklines-cli.test.js
- [x] Make the command line installable from GitHub ^cli-install after:cli-home needs:js who:claude done:2026-12-12
  bin tasklines + files in package.json; npx github:curtcox/todo#470e1ca and a devDependency install both ran next, link and edits in a scratch repo; package and link tests in tasklines-cli.test.js; docs in agent-tracking.md and README
- [x] Write a procedure for converting a repository to Tasklines ^adopt-guide needs:docs who:claude done:2026-12-12
  docs/adopting-tasklines.md; hooks, CI command and a STATUS.md conversion tried in a scratch repo on v0.1.0; skill adopt-tasklines in ~/.claude/skills
  Piloted on cronly 2026-12-12 (its commit f9dac5e, unpushed); fixes folded into the guide
  Converted hashbin.org 2026-12-12 on branch tasklines (3183b9b, unpushed); fixes folded in
  Converted pedway 2026-12-12 on main (a326ecd, unpushed): plan-section source, new AGENTS.md
  Converted calendar 2026-12-12 on main (66ae8d2, unpushed): phased plan
  Converted sheets 2026-12-12 on main (c059535, unpushed): ordered queue, ledger kept
  Converted tally 2026-12-12 on main (3ac9225, unpushed): deviations became tasks
  Earlier six (cronly … tally) are now on origin/main; hashbin.org's local checkout sits on branch deviation-tasks
  Converted and pushed 2026-12-12, STATUS sources: device-based-auth, P2PMFA, money-problems (npx), not-just-me (site ported), subetha (pnpm)
  Converted and pushed 2026-12-12, plan sources: binfire, gripeline, pages, notebooks, livelier, R, PythonOnline, GnuPlotOnline, Fragment Kit (npx)
  Converted and pushed 2026-12-12, seeded from docs: apptron, modl, ManimOnline, AudioOnline (npx), GPTScript, dba-actions, 256t.org, Still-QR, wash, TinCAN, slidev fork (npx)
- [x] Add an archive command for finished tasks ^archive needs:js who:claude done:2026-12-19
  Asked 2026-12-19: tasks, sections or --all sweep into TASKS-done.md; refuse if anything left names them
  archive REF…|--section|--all [--before] in scripts/tasklines.mjs; src/edit/archive.js reads back list, archive and both together; tests in archive.test.js, tasklines-archive.test.js; docs in agent-tracking.md

## Formats and testing

- [x] Confirm which reference tools can run headlessly in CI ^reference-tools needs:tests who:claude done:2026-12-11
  PLAN.md §10: topydo, cmark-gfm, Python icalendar, Mermaid. Emacs already checks Org where installed.
  All five run headlessly; findings in docs/reference-tools.md, readers in tests/reference/; todo.txt, GFM and iCalendar examples agree, Mermaid agrees once milestones map to due
- [x] Decide whether to add a TaskJuggler subset ^taskjuggler needs:decide who:curt done:2026-12-12
  curt chose no, not now: Tasklines covers resources and shifts; TaskJuggler's value is scheduling, which Todo would not do. PLAN.md §4 says not planned
- [x] Compare todo.txt, GFM, iCalendar and Mermaid with their reference tools ^reference-tests after:reference-tools needs:tests who:claude done:2026-12-11
  Unit tests skipped when the tool is missing, using tests/reference/; see docs/reference-tools.md.
  npm run test:reference: 9 tests pass with uv and Mermaid, skip with reasons without; fixed 4-column list markers read as tasks (scan.js)
- [x] Run the reference tests in CI ^reference-ci after:reference-tests needs:tests who:claude done:2026-12-11
  A job of this repository's own: setup-uv, emacs-nox, npm install --no-save mermaid@11.17.2.
  CI run 48937036092: reference job ran all 11 comparisons (Emacs, topydo, cmark-gfm, icalendar, Mermaid), none skipped
- [x] Named lists such as /groceries, saved, loaded and shared between devices and accounts ^named-lists needs:js,docs,tests who:claude done:2026-12-19
  Owner 2026-12-19: invite others to a list; approve once per device (DBA frame); merge changes and ask when they clash; push, deploy and release all the way. Upstream: hashbin.org ^shared-aliases, DBA ^hashbin-aliases-share, Fragment Kit ^named-documents
  Kit v0.10.0, HashBin and DBA live. 124 unit, 212 browser and 162 contract tests passed in Chromium, Firefox, WebKit, Pixel 7 and iPhone 14. A save on a real account is not yet tried.

## Fragment Kit

- [ ] Fragment Kit supports capability manifests ^kit-manifests who:fragment-kit #external
  Ticked by whoever notices the release.
- [ ] Serve a capability manifest ^manifest after:kit-manifests needs:js
  Clears deviation 7.9.1 in AGENTS.md.
