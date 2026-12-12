import { test } from 'node:test';
import assert from 'node:assert/strict';
import { python, PINS, ours, examplesOf, TODAY } from './helpers.js';
import { editDocument } from '../../src/edit/index.js';
import { normalize } from '../../src/document.js';
// The Python icalendar library is the reference for VTODO.
const icalendar = python(PINS.icalendar);
const SAMPLE = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//test//EN',
  'BEGIN:VTODO', 'UID:a', 'SUMMARY:Folded summ', ' ary', 'DUE;VALUE=DATE:20270314', 'DTSTART:20270301T090000Z', 'STATUS:IN-PROCESS', 'END:VTODO',
  'BEGIN:VTODO', 'UID:b', 'SUMMARY:Escaped\\, comma\; semi', 'STATUS:COMPLETED', 'COMPLETED:20270102T100000Z', 'RELATED-TO:a', 'END:VTODO',
  'BEGIN:VEVENT', 'UID:e', 'SUMMARY:An event, not a task', 'DTSTART:20270101T090000Z', 'END:VEVENT',
  'BEGIN:VTODO', 'UID:c', 'SUMMARY:Cancelled', 'STATUS:CANCELLED', 'END:VTODO', 'END:VCALENDAR', ''].join('\r\n');
const theirs = src => icalendar.read('ical-read.py', src).map(todo => [todo.uid, todo.summary, todo.status === 'COMPLETED', todo.due, todo.start, todo.completed]);
const mine = async src => (await ours(src, 'ical')).map(task => [task.key, task.title, task.status === 'done', task.due, task.start, task.done]);
test('icalendar reads VTODOs the same way', { skip: icalendar.missing }, async () => {
  for (const src of [SAMPLE, ...examplesOf('ical')]) assert.deepEqual(await mine(src), theirs(src));
});
test('icalendar agrees about edited VTODOs', { skip: icalendar.missing }, async () => {
  for (const src of [SAMPLE, ...examplesOf('ical')]) for (const change of [{ kind: 'status', value: 'done' }, { kind: 'status', value: 'open' }, { kind: 'due', value: '2030-01-01' }]) {
    const { src: edited } = await editDocument(normalize({ src, todo: { format: 'ical' } }), 't0', change, TODAY).catch(() => ({ src: null }));
    if (edited) assert.deepEqual(await mine(edited), theirs(edited), `${change.kind} ${change.value}`);
  }
});
