// Every status a task can be marked with and every state it can be in, with the
// words each part of the app uses for it. A new one is added here alone.

// What a source file says of a task. `box` is Tasklines' own mark (Obsidian
// shares it), `word` finishes “the task is …”, `became` starts a line of changes.
export const STATUSES = Object.freeze({
  open: { box: ' ', word: 'open', became: 'Reopened' },
  active: { box: '/', word: 'in progress', became: 'Started' },
  done: { box: 'x', word: 'done', became: 'Done' },
  cancelled: { box: '-', word: 'cancelled', became: 'Cancelled' },
  question: { box: null, word: 'in question', became: 'Changed' }, // only [x]it! has it
});
// Where a task stands once its dependencies, dates and people are counted.
// `label` heads it in the app, `word` finishes a sentence on the command line.
export const STATES = Object.freeze({
  ready: { label: 'Ready', word: 'ready' },
  active: { label: 'In progress', word: 'in progress' },
  blocked: { label: 'Blocked', word: 'held up' },
  later: { label: 'Not yet', word: 'not started yet' },
  done: { label: 'Done', word: 'done' },
  cancelled: { label: 'Cancelled', word: 'cancelled' },
});
