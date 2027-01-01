# Todo: work

The work list for this repository, in [Tasklines](docs/formats/tasklines.md).
Agents: see "Work tracking" in [AGENTS.md](AGENTS.md). Check it with
`node scripts/tasklines.mjs check --strict`.

- @curt Owner can:decide,review,release,secrets
- @claude Coding agent can:js,tests,docs
- @fragment-kit The kit this app is built on, in ../Tools-for-pages-with-state-in-URL-fragments

## Tracking agent work

- [x] Evaluate Tasklines for agent work ^evaluate done:2026-12-11
  See docs/agent-tracking.md.
- [x] Warn on misspelled and hidden fields ^near-miss after:evaluate done:2026-12-11
- [x] Add the check command ^check after:evaluate done:2026-12-11
- [x] Add next and show ^next after:check done:2026-12-11
- [x] Add verified edit commands ^edits after:next done:2026-12-11
- [x] Adopt TASKS.md, the agent rules and hooks here ^adopt after:edits who:claude done:2026-12-11
  TASKS.md, AGENTS.md Work tracking, .claude/settings.json hooks (SessionStart next, PostToolUse check), npm run check runs check --strict; hooks pipe-tested, all checks pass
- [x] Review the agent rules after a few weeks of use ^review after:adopt needs:decide who:curt done:2026-12-29
  Did claims, notes and evidence help? What was edited by hand, and why?
  Curt chose “Keep the claim, handoff, and evidence rules.”
- [x] Decide on a ref: field for issue, PR and commit links ^ref-field after:review needs:decide who:curt done:2026-12-29
  Curt chose “Add an optional ref: field without changing validation for existing lists.”
- [x] Decide whether cross-file names are needed ^cross-file after:review needs:decide who:curt done:2026-12-29
  Curt chose “Keep #external tasks and audit --fix as the supported approach.”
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
- [x] Find and fix misleading tasks across repositories ^task-problems who:claude needs:js,docs,tests done:2026-12-27
  tasklines audit, agenda and defer, with docs/task-problems.md; used on 38 lists: 113 misleading states down to 1
- [x] Check for misleading tasks in todospace.org ^todospace-audit after:task-problems needs:docs done:2026-12-28
  It is to replace the files as the place work is handed out (owner, 2026-12-27). Propose there the rules in docs/task-problems.md: finished upstream work, answered decisions, idle claims, work put off only in words. Done when its own list has the tasks.
  Proposed in its list and sent to todospace.org: ^outside-done, ^answered-decisions and ^waits-in-words. Idle claims are covered already: leases expire
- [x] Add optional Tasklines evidence references ^ref-field-build who:claude needs:js,tests after:ref-field done:2026-12-30
  Support links to issues and pull requests and references to commits as described in docs/agent-tracking.md. Surface them in Todo and preserve existing lists, including completed tasks that have no ref: field.
  Optional issue, pull request and commit references render in Todo and appear in tasklines show. Tasklines edits and rewrites preserve them. Verified by 138 unit, 217 browser, 207 contract and 11 reference tests, plus npm run check.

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

## Architecture

- [x] Test that every format, view and edit kind is registered everywhere ^registration-test needs:tests done:2026-12-31
  Each FORMATS id has a loader, editor, EDIT_KINDS, writer, mode in modes.js, guide and examples; each LAYOUTS entry a renderer and menu option. Only WRITERS and the AI suite are checked now.
  Done 2026-12-31: tests/unit/registration.test.js checks editors, edit kinds, writers, highlighting, parsers, guides and examples for each format, and the renderer, menu option and example for each view.
- [ ] Give each format one descriptor module ^format-modules after:registration-test needs:js
  src/formats/<id>/ exports id, label, mime, parse, edit, write, mode; registry.js gathers them instead of parallel maps in parsers.js, editors.js, convert/index.js, modes.js.
- [x] Build field-name lists from TASK_FIELDS ^field-lists after:registration-test needs:js done:2026-12-31
  Field names are copied by hand into the FIELD regex (registry.js), highlighting rules (modes.js) and DESCRIBE (ai-type.js).
  Done 2026-12-31: detection, highlighting and the AI's description are built from TASK_FIELDS (WORD_FIELDS). created: is now described to the AI, and done: and every: are colored in todo.txt. Test: every field is found, colored and described.
- [x] Build the view menu and view list from one table ^view-table after:registration-test needs:js done:2026-12-31
  LAYOUTS in document.js, the LAYOUTS map in render/view.js, the options in index.html and DESCRIBE each list the views; the format menu is already built from FORMATS.
  Done 2026-12-31: src/model/layouts.js names every view once; the menu, the settings check and the AI's description come from it. RENDERERS holds the drawings, and a test holds the two together.
- [x] Keep task statuses and their words in one table ^status-table needs:js done:2026-12-31
  Status words: STATUS in convert/index.js and merge.js, STATUS and STATE_WORDS in scripts/tasklines.mjs, STATES in render/shared.js; boxes also in markdown/flavors.js.
  Done 2026-12-31: src/model/states.js holds STATUSES and STATES with the words for the app, the loss report, the change list and the command line. The box marks of Markdown come from it too.
- [x] Make edit kinds a table ^edit-kind-table after:registration-test needs:js done:2026-12-31
  A kind is described in a comment, gated in EDIT_KINDS, checked in an if/else in onlyChanged and switched on in each editor. Keep the re-read check as strict as now.
  Done 2026-12-31: src/edit/kinds.js describes each kind, what it must read back as and when it is refused. The check is as strict as before: 3,547 edits across the examples give the same result, and a test spoils every kind's editor and sees it refused.
- [ ] Move format detection next to each format ^detect-per-format after:format-modules needs:js,tests
  detect() in registry.js is an ordered cascade holding other formats' regexes (ORG, TASKPAPER, OBSIDIAN); make each format's test and the order explicit.
- [x] Let each view keep its own focus and scroll on redraw ^view-restore needs:js,tests done:2026-12-31
  renderView knows .td-graph, .td-gantt-chart, .td-board and the calendar's data-month to restore focus and scroll; each view should say what it keeps.
  Done 2026-12-31: each view marks what it keeps with data-keep, and view.js restores scroll and focus without naming any view. The graph and the chart now keep the focus as well (tests/browser/app.spec.js).
- [x] Simplify the loss report in compare() ^compare-cleanup needs:js,tests done:2026-12-31
  Section headings are checked twice through overlapping conditions (convert/index.js:37-39), and alt is skipped when images differ.
  Done 2026-12-31: headings are checked once, and headings that appear where the source had none are reported. A description lost from a kept picture is reported even when another picture is lost (tests/unit/convert.test.js).
- [ ] Take the AI's other-format check from format metadata ^ai-validate after:format-modules needs:js
  validate() in ai-type.js hard-codes ['ical', 'mermaid'] as formats that are plainly different.
- [ ] Make the command line reuse the app's state helpers ^cli-state after:status-table needs:js
  scripts/tasklines.mjs re-implements isClosed inline and keeps its own box map, the inverse of ALL_BOXES.

## Architecture checks

- [ ] Survey tools that could have flagged these issues ^check-survey needs:js,docs
  Candidates: dependency-cruiser or a script (boundaries, DOM-free core), jscpd (copies), ESLint max-len/complexity/no-restricted-imports, knip (unused exports). Write findings in docs/.
- [x] Choose which architecture checks to adopt ^check-choice after:check-survey needs:decide who:curt done:2026-12-31
  New devDependencies or a hand-written script; which checks fail the build and which only warn.
  Owner 2026-12-31 (asked in session): use the rule already chosen elsewhere. After the survey, adopt ESLint and jscpd at pinned versions plus custom scripts, as development tools only; baseline what exists today and fail the build only on new findings. Ask again only if the survey shows this does not fit.
- [ ] Check module boundaries ^boundary-check after:check-choice,check-survey needs:js,tests
  pipeline, model, analyze, formats, convert and edit stay DOM-free; render/view.js does not reach into individual views; only registry modules list formats.
- [ ] Check that shared names are spelled only where they are owned ^owner-check after:check-choice,check-survey needs:js,tests
  Format ids, view names, field names and status words appear as literals only in the module that owns them, with an allowlist for docs, examples and tests.
- [ ] Detect copied code ^copy-check after:check-choice,check-survey needs:js
  Would have flagged repeated status tables and the CLI's copies of app logic.
- [ ] Limit line length and branching ^size-check after:check-choice,check-survey needs:js
  86 lines in src/ run over 200 characters, so one-line special cases are easy to miss in review.
- [ ] Run the architecture checks in npm run check, CI and release ^check-ci after:boundary-check,owner-check,copy-check,size-check needs:js
  Add to npm run check, and confirm the shared test workflow (test.yml @v4) runs it; deploy.yml needs test, so a failure there blocks deploy.

## Diagnostics

- [x] Fragment Kit releases "Report a problem" (its ^diag-kit) ^diag-ready who:fragment-kit #external done:2026-12-27
  Fragment Kit v0.12.0 is released (2026-12-23) with it
  Finished in Tools-for-pages-with-state-in-URL-fragments as ^diag-kit on 2026-12-23 (tasklines audit --fix)
- [x] "Report a problem": send a diagnostic log through SubEtha ^diagnostics needs:tests who:claude after:diag-ready done:2026-12-23
  Owner decisions 2026-12-22. An app sends a log only when the person agrees: they press "Report a problem", or accept the offer made after an error. They see exactly what will be sent first. Tokens, keys and message contents are always removed. Reports are encrypted on the sender's device; only the topic's owner, and agents the owner gives a read-only key, can read them. Everyone can report, signed in or not. An unpaid user can send 5 reports an hour and 20 a day from one device; a report sent in parts counts once.
  Take it from the pinned Fragment Kit release, set this app's topic in its configuration (none in a fork until its owner sets one), and record this app's own steps and errors. Leave out task text. Test that reporting works signed out, that planted secrets are removed, and that nothing is sent without agreement. Disclose it where the app says what it sends.
  Claimed with --force: ^diag-ready is external and stays open here, but Fragment Kit v0.12.0 is released
  Fragment Kit v0.12.0: button, offer after errors, steps (opened a list, edited a task), docs/problem-reports.md. The kit's contract tests run here signed out against a fake relay: planted text, key and address are absent, nothing is sent before Send, no button without a topic. Chromium and phone size here; CI runs the rest. Off until the owner makes a topic (subetha reports init @you/todo-reports) and sets feedback.problemReports in app-config.json.
  Now on Fragment Kit v0.12.1: an error's message is left out of a report when the open document cannot be read.
