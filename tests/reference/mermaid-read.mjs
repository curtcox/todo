// Reads a Mermaid Gantt chart on stdin with Mermaid itself, in headless Chromium
// through the Playwright the browser tests already use, and prints its tasks as JSON.
// Mermaid needs a DOM, so it cannot run in Node alone.
// Run: node tests/reference/mermaid-read.mjs path/to/mermaid/dist/mermaid.min.js < chart.mmd
// (npm install mermaid@11.17.2 in a scratch folder gives the file.)
import fs from 'node:fs';
import { chromium } from 'playwright';

const src = fs.readFileSync(0, 'utf8'), browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.setContent('<!doctype html><body></body>');
  await page.addScriptTag({ content: fs.readFileSync(process.argv[2], 'utf8') });
  const tasks = await page.evaluate(async text => {
    globalThis.mermaid.initialize({ startOnLoad: false });
    const diagram = await globalThis.mermaid.mermaidAPI.getDiagramFromText(text);
    const day = date => date ? new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10) : null;
    return diagram.db.getTasks().map(task => ({ id: task.id, title: task.task.trim(), section: task.section, start: day(task.startTime), end: day(task.endTime),
      done: Boolean(task.done), active: Boolean(task.active), milestone: Boolean(task.milestone), crit: Boolean(task.crit) }));
  }, src);
  console.log(JSON.stringify(tasks, null, 1));
} finally { await browser.close(); }
