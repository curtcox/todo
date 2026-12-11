// Gallery catalog. Examples pin `today` so renders and covers stay deterministic.
// Pictures are served with the app, at its own address.
const picture = (alt, file) => `![${alt}](https://curtcox.github.io/todo/images/${file})`;
const doc = (src, layout = 'outline') => ({ src, todo: { format: 'auto', layout, show: 'all', today: '2027-03-05', weekStart: 1 } });
export const examples = [
  { id: 'tasklines-workshop', title: 'Garden workshop', tags: ['tasklines', 'dependencies', 'people'], useCases: ['plan a building project', 'see who can do what, and when'], cover: 'covers/tasklines-workshop.png',
    description: 'A building project with parts, dependencies, people, skills and due dates.',
    document: doc(`# Garden workshop

- @ana can:carpentry,wiring free:Mon-Fri/17:00-20:00,Sat away:2027-03-20..2027-03-28
- @ben can:digging free:Sat-Sun

## Build

- [x] Choose the site ^site done:2027-02-20
- [ ] Lay the foundation ^base after:site needs:digging who:ben est:6h due:2027-03-14
  - [x] Level the ground done:2027-02-27
  - [ ] Pour the slab est:3h ${picture('Slab plan', 'slab.svg')}
- [/] Order the timber ^timber due:2027-03-01
- [ ] Frame the walls after:base,timber needs:carpentry who:ana est:10h
- [ ] Run the cable after:base needs:wiring gives:power who:ana est:4h
- [ ] Install the saw needs:power ${picture('Table saw', 'saw.svg')}
`) },
  { id: 'tasklines-board', title: 'Making a zine', tags: ['tasklines', 'board'], useCases: ['see work in progress on a board'], cover: 'covers/tasklines-board.png',
    description: 'A small project as a board: what is ready, under way, waiting and done.',
    document: doc(`# Making a zine

- [x] Pick a theme ^theme done:2027-02-22 who:ana
- [x] Find writers ^writers done:2027-02-27 who:ben
- [/] Write the comic ^comic who:ana due:2027-03-12 #art
- [/] Edit the interview ^interview after:writers who:ben due:2027-03-03
- [ ] Draw the cover ^cover after:theme who:ana !high #art
- [ ] Choose paper ^paper
- [ ] Lay out the pages ^layout after:comic,interview,cover who:ben
- [ ] Print it after:layout,paper
- [ ] Sell it at the fair start:2027-04-10
`, 'board') },
  { id: 'tasklines-agenda', title: 'The week ahead', tags: ['tasklines', 'agenda'], useCases: ['see what is due this week'], cover: 'covers/tasklines-agenda.png',
    description: 'What is late, what is due and what is coming, day by day.',
    document: doc(`# The week ahead

- [ ] Renew the bus pass due:2027-03-03
- [ ] Call the bank due:2027-03-05 !high est:20m
- [ ] Water the plants due:2027-03-05
- [/] Finish the report due:2027-03-08 est:3h #work
- [ ] Parents’ evening due:2027-03-09
- [ ] Pick a birthday present due:2027-03-11
- [ ] Book the summer train due:2027-03-26
- [ ] Sort the photos
`, 'agenda') },
  { id: 'gfm-packing', title: 'Packing for a hike', tags: ['github', 'pictures'], useCases: ['pack from a list with pictures'], cover: 'covers/gfm-packing.png',
    description: 'A packing list with a picture beside each thing.',
    document: doc(`# Packing for a hike

## Wear

- [x] Boots ${picture('Brown walking boots', 'boots.svg')}
- [ ] Rain jacket

## Carry

- [ ] Tent ${picture('Orange tent', 'tent.svg')}
  - [x] Poles
  - [ ] Twelve pegs
- [ ] Stove ${picture('Camping stove', 'stove.svg')}
  - [ ] Full gas can
- [ ] Map
`, 'outline') },
  { id: 'tasklines-learning', title: 'Learning to sail', tags: ['tasklines', 'capabilities'], useCases: ['plan a learning path', 'see what finishing a task unlocks'], cover: 'covers/tasklines-learning.png',
    description: 'Finishing one course gives an ability that the next one needs.',
    document: doc(`# Learning to sail

- [x] Swim 50 metres gives:swimming done:2027-01-16
- [/] Beginner course needs:swimming gives:crewing due:2027-04-10
- [ ] Crew in a club race needs:crewing
- [ ] Skipper course needs:crewing gives:skippering due:2027-07-03
- [ ] Charter a boat for a week needs:skippering start:2027-08-07
`) },
  { id: 'tasklines-launch', title: 'Launch schedule', tags: ['tasklines', 'gantt'], useCases: ['see a project on a timeline'], cover: 'covers/tasklines-launch.png',
    description: 'Start and due dates drawn as a Gantt chart, with arrows for what waits for what.',
    document: doc(`# Newsletter launch

- [x] Pick a name ^name start:2027-02-08 done:2027-02-12
- [x] Design the template ^design after:name start:2027-02-15 done:2027-02-24
- [/] Write issue one ^write after:name start:2027-02-22 due:2027-03-10
- [ ] Find ten testers ^testers start:2027-02-22 due:2027-03-03
- [ ] Test send ^test after:design,write,testers start:2027-03-11 due:2027-03-15
- [ ] Fix what the testers find ^fix after:test start:2027-03-16 due:2027-03-22
- [ ] Launch after:fix due:2027-03-25
`, 'gantt') },
  { id: 'tasklines-graph', title: 'Sunday roast', tags: ['tasklines', 'dependencies'], useCases: ['see what has to happen first'], cover: 'covers/tasklines-graph.png',
    description: 'A dinner as a dependency graph: what waits for what.',
    document: doc(`# Sunday roast

- [x] Buy the food ^shop
- [x] Heat the oven ^oven gives:hot-oven
- [/] Roast the chicken ^chicken after:shop needs:hot-oven
- [ ] Peel the potatoes ^peel after:shop
- [ ] Roast the potatoes ^potatoes after:peel needs:hot-oven
- [ ] Rest the chicken ^rest after:chicken
- [ ] Make gravy ^gravy after:rest
- [ ] Set the table ^table
- [ ] Serve after:potatoes,rest,gravy,table
`, 'graph') },
  { id: 'tasklines-calendar', title: 'A month of chores', tags: ['tasklines', 'calendar'], useCases: ['see due dates on a calendar'], cover: 'covers/tasklines-calendar.png',
    description: 'Due dates and finished tasks on a calendar.',
    document: doc(`# March

- [x] Pay the rent done:2027-03-01
- [x] Service the boiler done:2027-03-04
- [ ] Return library books due:2027-03-03
- [ ] Plant the peas due:2027-03-13
- [ ] Clean the gutters due:2027-03-20
- [ ] Book the dentist due:2027-03-20
- [ ] File taxes due:2027-03-31
`, 'calendar') },
  { id: 'tasklines-capabilities', title: 'Who can do what', tags: ['tasklines', 'capabilities', 'people'], useCases: ['find missing skills'], cover: 'covers/tasklines-capabilities.png',
    description: 'A village fair: the abilities it needs, who has them, and which tasks unlock the rest.',
    document: doc(`# Village fair

- @ana can:cooking,first-aid
- @ben can:sound
- @the-van can:hauling

- [x] Get the food permit gives:food-permit done:2027-02-26
- [ ] Hire a generator gives:power due:2027-03-12
- [ ] Run the food stall needs:cooking,food-permit who:ana
- [ ] Play music needs:sound,power who:ben
- [ ] Bring the tents needs:hauling
- [ ] Judge the dogs needs:dog-judging
`, 'capabilities') },
  { id: 'tasklines-workload', title: 'Who has time', tags: ['tasklines', 'availability', 'people'], useCases: ['check that people have time for their work'], cover: 'covers/tasklines-workload.png',
    description: 'Hours of work against hours free, week by week, with warnings where they do not fit.',
    document: doc(`# Moving house

- @ana free:Mon-Fri/18:00-20:00 away:2027-03-15..2027-03-21
- @ben free:Sat-Sun/10:00-16:00

- [ ] Pack the kitchen who:ana est:14h due:2027-03-12
- [ ] Sort the paperwork who:ana est:3h due:2027-03-19
- [ ] Pack the garage who:ben est:20h due:2027-03-14
- [ ] Paint the hall who:ana,ben est:12h due:2027-04-04
- [ ] Hang the pictures who:ana est:2h
`, 'workload') },
  { id: 'tasklines-progress', title: 'Reading challenge', tags: ['tasklines', 'completion dates'], useCases: ['see progress over time'], cover: 'covers/tasklines-progress.png',
    description: 'Completion dates drawn as progress over time.',
    document: doc(`# Reading challenge

- [x] Middlemarch done:2027-01-09
- [x] Kindred done:2027-01-17
- [x] Dune done:2027-01-31
- [x] Beloved done:2027-02-08
- [x] Persuasion done:2027-02-08
- [x] Solaris done:2027-02-21
- [x] Emma done:2027-03-02
- [/] Ulysses
- [ ] Dracula due:2027-03-31
- [ ] Piranesi
`, 'progress') },
  { id: 'gfm-basic', title: 'A plain checklist', tags: ['github', 'basic'], useCases: ['keep a simple checklist', 'share a packing list'], cover: 'covers/gfm-basic.png',
    description: 'An ordinary Markdown checklist, as on GitHub, is already a todo list.',
    document: doc(`# Weekend trip

- [x] Book the cabin
- [ ] Pack
  - [x] Boots
  - [ ] Rain jacket
  - [ ] Head torch
- [ ] Water the plants
`) },
  { id: 'gfm-workshop', title: 'Garden workshop, as a GitHub checklist', tags: ['github', 'same plan'], useCases: ['keep a plan in a GitHub issue'], cover: 'covers/gfm-workshop.png',
    description: 'The workshop plan as a GitHub checklist. Extra fields at the ends of lines add names and dependencies.',
    document: doc(`# Garden workshop

- [x] Choose the site id:site
- [ ] Lay the foundation id:base after:site due:2027-03-14
  - [x] Level the ground
  - [ ] Pour the slab ${picture('Slab plan', 'slab.svg')}
- [ ] Order the timber id:timber due:2027-03-01
- [ ] Frame the walls after:base,timber
- [ ] Run the cable id:cable after:base
- [ ] Install the saw after:cable
`) },
  { id: 'obsidian-workshop', title: 'Garden workshop, in Obsidian Tasks', tags: ['obsidian', 'same plan'], useCases: ['view tasks from an Obsidian vault'], cover: 'covers/obsidian-workshop.png',
    description: 'The workshop plan in the Obsidian Tasks plugin’s emoji fields.',
    document: doc(`# Garden workshop

- [x] Choose the site 🆔 site ✅ 2027-02-20
- [ ] Lay the foundation 🆔 base ⛔ site 📅 2027-03-14
  - [x] Level the ground ✅ 2027-02-27
  - [ ] Pour the slab ${picture('Slab plan', 'slab.svg')}
- [/] Order the timber 🆔 timber ⏫ 📅 2027-03-01
- [ ] Frame the walls ⛔ base,timber
- [ ] Run the cable 🆔 cable ⛔ base
- [ ] Install the saw ⛔ cable
`) },
  { id: 'todotxt-workshop', title: 'Garden workshop, in todo.txt', tags: ['todo.txt', 'same plan'], useCases: ['view a todo.txt or topydo file'], cover: 'covers/todotxt-workshop.png',
    description: 'The workshop plan in todo.txt, with topydo’s tags for parts and this app’s for dependencies.',
    document: doc(`x 2027-02-20 2027-02-01 Choose the site +workshop id:site
Lay the foundation +workshop id:base after:site due:2027-03-14
x 2027-02-27 2027-02-01 Level the ground +workshop p:base
Pour the slab +workshop p:base img:https://curtcox.github.io/todo/images/slab.svg
(A) Order the timber +workshop @phone id:timber due:2027-03-01
Frame the walls +workshop after:base,timber
Run the cable +workshop id:cable after:base
Install the saw +workshop after:cable
`) },
  { id: 'org-workshop', title: 'Garden workshop, in Org-mode', tags: ['org-mode', 'same plan'], useCases: ['view an Emacs Org file'], cover: 'covers/org-workshop.png',
    description: 'The workshop plan as Org headlines, with deadlines, properties and checkboxes.',
    document: doc(`#+TITLE: Garden workshop
#+TODO: TODO STARTED | DONE CANCELLED

* Build
** DONE Choose the site
CLOSED: [2027-02-20 Sat]
:PROPERTIES:
:ID: site
:END:
** TODO Lay the foundation
DEADLINE: <2027-03-14 Sun>
:PROPERTIES:
:ID: base
:BLOCKER: ids(site)
:END:
*** DONE Level the ground
CLOSED: [2027-02-27 Sat]
*** TODO Pour the slab
[[https://curtcox.github.io/todo/images/slab.svg]]
** STARTED Order the timber
DEADLINE: <2027-03-01 Mon>
:PROPERTIES:
:ID: timber
:END:
** TODO Frame the walls
:PROPERTIES:
:BLOCKER: ids(base timber)
:END:
** TODO Run the cable
:PROPERTIES:
:ID: cable
:BLOCKER: ids(base)
:END:
** TODO Install the saw
:PROPERTIES:
:BLOCKER: ids(cable)
:END:
`) },
  { id: 'taskpaper-workshop', title: 'Garden workshop, in TaskPaper', tags: ['taskpaper', 'same plan'], useCases: ['view a TaskPaper file'], cover: 'covers/taskpaper-workshop.png',
    description: 'The workshop plan in TaskPaper, with @tags for dates and dependencies.',
    document: doc(`Garden workshop:
\t- Choose the site @id(site) @done(2027-02-20)
\t- Lay the foundation @id(base) @after(site) @due(2027-03-14)
\t\t- Level the ground @done(2027-02-27)
\t\t- Pour the slab @img(https://curtcox.github.io/todo/images/slab.svg)
\t- Order the timber @id(timber) @due(2027-03-01)
\t- Frame the walls @after(base,timber)
\t- Run the cable @id(cable) @after(base)
\t- Install the saw @after(cable)
`) },
  { id: 'xit-workshop', title: 'Garden workshop, in [x]it!', tags: ['[x]it!', 'same plan'], useCases: ['view an [x]it! file'], cover: 'covers/xit-workshop.png',
    description: 'The workshop plan in [x]it!, with #tags for names and dependencies.',
    document: doc(`Garden workshop
[x] Choose the site #id=site #done=2027-02-20
[ ] Lay the foundation -> 2027-W10 #id=base #after=site
[x] Level the ground #p=base #done=2027-02-27
[ ] Pour the slab #p=base
    #img="https://curtcox.github.io/todo/images/slab.svg"
[@] ! Order the timber -> 2027-03-01 #id=timber
[ ] Frame the walls #after="base,timber"
[ ] Run the cable #id=cable #after=base
[ ] Install the saw #after=cable

To decide
[?] Paint it green or blue?
[~] Build a second floor
`) },
  { id: 'ical-workshop', title: 'Garden workshop, in iCalendar', tags: ['icalendar', 'same plan'], useCases: ['view tasks exported from a calendar app'], cover: 'covers/ical-workshop.png',
    description: 'The workshop plan as iCalendar to-dos, as calendar and task apps exchange them.',
    document: doc(`BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//todo//todo//EN
X-WR-CALNAME:Garden workshop
BEGIN:VTODO
UID:site
DTSTAMP:20270305T000000Z
SUMMARY:Choose the site
STATUS:COMPLETED
COMPLETED:20270220T120000Z
END:VTODO
BEGIN:VTODO
UID:base
DTSTAMP:20270305T000000Z
SUMMARY:Lay the foundation
STATUS:NEEDS-ACTION
DUE;VALUE=DATE:20270314
RELATED-TO;RELTYPE=DEPENDS-ON:site
END:VTODO
BEGIN:VTODO
UID:level-the
DTSTAMP:20270305T000000Z
SUMMARY:Level the ground
STATUS:COMPLETED
COMPLETED:20270227T120000Z
RELATED-TO:base
END:VTODO
BEGIN:VTODO
UID:pour-the
DTSTAMP:20270305T000000Z
SUMMARY:Pour the slab
STATUS:NEEDS-ACTION
RELATED-TO:base
IMAGE;VALUE=URI;X-TODO-ALT="Slab plan":https://curtcox.github.io/todo/imag
 es/slab.svg
END:VTODO
BEGIN:VTODO
UID:timber
DTSTAMP:20270305T000000Z
SUMMARY:Order the timber
STATUS:IN-PROCESS
DUE;VALUE=DATE:20270301
PRIORITY:1
END:VTODO
BEGIN:VTODO
UID:frame-the
DTSTAMP:20270305T000000Z
SUMMARY:Frame the walls
STATUS:NEEDS-ACTION
RELATED-TO;RELTYPE=DEPENDS-ON:base
RELATED-TO;RELTYPE=DEPENDS-ON:timber
END:VTODO
BEGIN:VTODO
UID:cable
DTSTAMP:20270305T000000Z
SUMMARY:Run the cable
STATUS:NEEDS-ACTION
RELATED-TO;RELTYPE=DEPENDS-ON:base
END:VTODO
BEGIN:VTODO
UID:install-the
DTSTAMP:20270305T000000Z
SUMMARY:Install the saw
STATUS:NEEDS-ACTION
RELATED-TO;RELTYPE=DEPENDS-ON:cable
END:VTODO
END:VCALENDAR
`) },
  { id: 'mermaid-launch', title: 'Launch schedule, in Mermaid', tags: ['mermaid', 'gantt'], useCases: ['view a Mermaid Gantt chart as tasks'], cover: 'covers/mermaid-launch.png',
    description: 'A Mermaid Gantt chart, with dates worked out from what follows what.',
    document: doc(`gantt
    title Newsletter launch
    dateFormat YYYY-MM-DD
    section Prepare
    Pick a name :done, name, 2027-02-08, 5d
    Design the template :done, design, after name, 12d
    Find ten testers :crit, testers, 2027-02-22, 10d
    section Publish
    Write issue one :active, write, 2027-02-22, 2027-03-11
    Test send :test, after write testers, 5d
    Fix what the testers find :fix, after test, 1w
    Launch :milestone, launch, after fix, 0d
`, 'gantt') },
  { id: 'tasklines-problems', title: 'When something is wrong', tags: ['tasklines', 'problems'], useCases: ['see how mistakes are reported'], cover: 'covers/tasklines-problems.png',
    description: 'A list with mistakes in it. Each is explained below the tasks, with its line number.',
    document: doc(`# When something is wrong

- @ana can:cooking
- [ ] Waits for itself, in the end ^a after:b
- [ ] Goes round in a circle ^b after:a
- [ ] Waits for nobody knows what after:missing
- [ ] Due on no such day due:2027-02-30
- [ ] Needs an ability nobody has needs:juggling who:ana
- [ ] Given to a stranger who:zed
- [ ] Starts after it is due start:2027-03-20 due:2027-03-10
- [ ] Nothing wrong here
`, 'outline') },
];
