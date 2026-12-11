// Gallery catalog. Examples pin `today` so renders and covers stay deterministic.
// Pictures are served with the app, at its own address.
const picture = (alt, file) => `![${alt}](https://curtcox.github.io/todo/images/${file})`;
const doc = src => ({ src, todo: { format: 'auto', layout: 'outline', show: 'all', today: '2027-03-05', weekStart: 1 } });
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
  { id: 'tasklines-basic', title: 'A plain checklist', tags: ['tasklines', 'basic'], useCases: ['keep a simple checklist', 'share a packing list'], cover: 'covers/tasklines-basic.png',
    description: 'An ordinary Markdown checklist is already a todo list.',
    document: doc(`# Weekend trip

- [x] Book the cabin
- [ ] Pack
  - [x] Boots
  - [ ] Rain jacket
  - [ ] Head torch
- [ ] Water the plants
`) },
  { id: 'tasklines-learning', title: 'Learning to sail', tags: ['tasklines', 'capabilities'], useCases: ['plan a learning path', 'see what finishing a task unlocks'], cover: 'covers/tasklines-learning.png',
    description: 'Finishing one course gives an ability that the next one needs.',
    document: doc(`# Learning to sail

- [x] Swim 50 metres gives:swimming done:2027-01-16
- [/] Beginner course needs:swimming gives:crewing due:2027-04-10
- [ ] Crew in a club race needs:crewing
- [ ] Skipper course needs:crewing gives:skippering due:2027-07-03
- [ ] Charter a boat for a week needs:skippering start:2027-08-07
`) },
];
