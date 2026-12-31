import { test, expect } from '@playwright/test';
import { getSource, setSource } from './editor.js';

const ready = async (page, href = './') => { await page.goto(href); await page.locator('body[data-ready="true"]').waitFor(); };
const open = async (page, doc, view) => {
  await ready(page);
  const href = await page.evaluate(async ({ doc, view }) => {
    const { urlState } = await import('./src/config.js');
    return urlState.build(doc, view ? { view } : {}).href;
  }, { doc, view });
  await page.goto('about:blank'); await ready(page, href);
};
const isPhone = info => Boolean(info.project.use.isMobile);
const tab = (page, name) => page.getByRole('tab', { name, exact: true });

test('split, source and tasks each fill the workspace and travel in the link', async ({ page }, info) => {
  test.skip(isPhone(info), 'Split view is the desktop default only.');
  await page.setViewportSize({ width: 1200, height: 800 }); await ready(page);
  await expect(tab(page, 'Split')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#editor-panel')).toBeVisible(); await expect(page.locator('#preview-panel')).toBeVisible();
  const width = async id => (await page.locator(id).boundingBox()).width;
  const whole = await width('#workspace');
  for (const [name, shown, hidden, view] of [['Source', '#editor-panel', '#preview-panel', 'source'], ['Tasks', '#preview-panel', '#editor-panel', 'tasks']]) {
    await tab(page, name).click();
    await expect(page.locator(hidden)).toBeHidden();
    expect((await tab(page, name).boundingBox()).y).toBeLessThan((await page.locator(shown).boundingBox()).y);
    expect(Math.abs(whole - await width(shown))).toBeLessThan(3);
    await expect.poll(() => new URL(page.url()).searchParams.get('view')).toBe(view);
  }
  await page.reload(); await page.locator('body[data-ready="true"]').waitFor();
  await expect(tab(page, 'Tasks')).toHaveAttribute('aria-selected', 'true');
  await tab(page, 'Split').click();
  await expect.poll(() => new URL(page.url()).searchParams.has('view')).toBe(false);
});

test('evidence URLs are links and bare commit IDs stay readable', async ({ page }) => {
  const url = 'https://example.org/issues/12';
  await open(page, { src: `- [x] Shipped ref:${url},62b0528\n- [x] Legacy`, todo: { show: 'all' } }, 'tasks');
  const tasks = page.locator('#todo-view');
  await expect(tasks.getByRole('link', { name: url })).toHaveAttribute('href', url);
  await expect(tasks.locator('code').getByText('62b0528')).toBeVisible();
  await expect(tasks.getByText('Legacy')).toBeVisible();
});
test('the toolbar and tabs leave the window to the list', async ({ page }, info) => {
  test.skip(isPhone(info), 'Desktop layout.');
  await page.setViewportSize({ width: 1280, height: 720 }); await ready(page);
  expect((await tab(page, 'Split').boundingBox()).height).toBeLessThan(60);
  expect((await page.locator('#source').boundingBox()).y).toBeLessThan(220);
});

test('full screen enters and leaves', async ({ page, browserName }, info) => {
  test.skip(isPhone(info) || browserName !== 'chromium', 'Headless full screen is dependable only in desktop Chromium.');
  await ready(page);
  const button = page.locator('#fullscreen-toggle');
  if (!(await button.isVisible())) await page.locator('.fk-more').click();
  await page.getByRole('button', { name: 'Full screen', exact: true }).locator('visible=true').click();
  await expect.poll(() => page.evaluate(() => document.fullscreenElement?.id)).toBe('workspace');
  await page.evaluate(() => document.exitFullscreen());
  await expect.poll(() => page.evaluate(() => document.fullscreenElement)).toBe(null);
});

test('edits render, reach the link, and survive reopening it', async ({ page }, info) => {
  await ready(page);
  if (isPhone(info)) await tab(page, 'Source').click();
  await setSource(page, '- [ ] Feed the cat due:2027-03-01');
  await expect(page.locator('#todo-view')).toContainText('Feed the cat');
  await expect.poll(() => page.evaluate(async () => (await import('./src/config.js')).urlState.parse(location.href).doc?.src)).toBe('- [ ] Feed the cat due:2027-03-01');
  const href = page.url();
  await page.goto('about:blank'); await ready(page, href);
  expect(await getSource(page)).toBe('- [ ] Feed the cat due:2027-03-01');
});

test('settings in a link survive an edit', async ({ page }, info) => {
  await open(page, { src: '- [ ] a', todo: { show: 'todo', today: '2027-03-05' } });
  if (isPhone(info)) await tab(page, 'Source').click();
  await setSource(page, '- [ ] b');
  await expect.poll(() => page.evaluate(async () => {
    const { src, todo } = (await import('./src/config.js')).urlState.parse(location.href).doc;
    return [src, todo.show, todo.today];
  })).toEqual(['- [ ] b', 'todo', '2027-03-05']);
});

test('a broken link says so and keeps the current list', async ({ page }) => {
  await open(page, { src: '- [ ] keep me' });
  await page.evaluate(() => { location.hash = 'v1.!!!'; });
  await expect(page.locator('#app-status')).not.toBeEmpty();
  expect(await getSource(page)).toBe('- [ ] keep me');
});

test('source text is shown as text, never as markup', async ({ page }) => {
  await open(page, { src: '- [ ] <img src=x onerror="window.pwned=1"> <b>bold</b>' });
  await expect(page.locator('#todo-view')).toContainText('<img src=x onerror="window.pwned=1"> <b>bold</b>');
  await expect(page.locator('#todo-view img, #todo-view b')).toHaveCount(0);
  expect(await page.evaluate(() => window.pwned)).toBeUndefined();
});

test('the source editor is Ace with Tasklines highlighting', async ({ page }) => {
  await open(page, { src: '- [x] Done ^site due:2027-03-01' }, 'source');
  await expect(page.locator('#source')).toHaveAttribute('data-editor', 'ace');
  await expect(page.locator('#source .ace_constant.ace_numeric')).toHaveText('due:2027-03-01');
});

test('download source saves Markdown', async ({ page }) => {
  await ready(page);
  await page.locator('.fk-more').click();
  const button = page.getByRole('button', { name: 'Download source', exact: true }).locator('visible=true');
  const [file] = await Promise.all([page.waitForEvent('download'), button.click()]);
  expect(file.suggestedFilename()).toBe('todo.md');
});

test('every gallery example opens in the editor', async ({ page }) => {
  test.slow(); // every example, twice
  await page.goto('gallery.html'); await page.locator('body[data-ready="true"]').waitFor();
  const examples = await page.evaluate(() => import('./src/examples.js').then(m => m.examples.map(e => ({ id: e.id, title: e.title, src: e.document.src }))));
  await expect(page.locator('.fk-gallery-card')).toHaveCount(examples.length);
  for (const example of examples) {
    await page.goto('gallery.html');
    await page.getByRole('link', { name: `Open ${example.title}`, exact: true }).click();
    await page.locator('body[data-ready="true"] #source').waitFor();
    expect(await getSource(page)).toBe(example.src);
    await ready(page, `./?example=${example.id}`);
    expect(await getSource(page)).toBe(example.src);
  }
});

test('opening the app contacts no other site', async ({ page }) => {
  const external = [], own = new URL(test.info().project.use.baseURL).origin;
  page.on('request', request => { if (request.resourceType() === 'image') return; const url = new URL(request.url()); if (url.protocol.startsWith('http') && url.origin !== own) external.push(url.href); });
  await ready(page);
  await expect(page.locator('#todo-view')).toHaveAttribute('aria-busy', 'false');
  expect(external).toEqual([]);
});

const WORKSHOP = './?example=tasklines-workshop';
test('the workshop draws as an outline and as a board', async ({ page }) => {
  await ready(page, WORKSHOP + '&view=tasks');
  const view = page.locator('#todo-view');
  await expect(view).toContainText('Garden workshop'); await expect(view).toContainText('2 of 7 done');
  const row = page.locator('.td-item', { hasText: 'Install the saw' }).last();
  await expect(row).toHaveClass(/is-blocked/); await expect(row).toContainText('Waiting for “Run the cable”, which gives power');
  await expect(view.locator('.td-item', { hasText: 'Lay the foundation' }).first().locator('.td-item')).toHaveCount(2);
  await page.locator('#layout').selectOption('board');
  await expect(page.getByRole('region', { name: 'Blocked' })).toContainText('Frame the walls');
  await page.locator('#show').selectOption('done');
  await expect(view).toContainText('Choose the site'); await expect(view).not.toContainText('Frame the walls');
  await expect.poll(() => page.evaluate(async () => { const { todo } = (await import('./src/config.js')).urlState.parse(location.href).doc; return [todo.layout, todo.show]; })).toEqual(['board', 'done']);
});
test('a task leads to its source line, and problems are listed', async ({ page }) => {
  await open(page, { src: '# T\n\n- [ ] One\n- [ ] Two after:nope' }, 'tasks');
  await expect(page.locator('.td-diagnostics')).toContainText('No task is named “nope”');
  await page.getByRole('button', { name: 'Show “Two” in source' }).click();
  await expect(page.locator('#editor-panel')).toBeVisible();
  expect(await page.locator('#source').evaluate(node => node.todoEditor.selection().text)).toBe('- [ ] Two after:nope');
});
test('pictures load without a referrer, and broken ones are marked', async ({ page }) => {
  const seen = [];
  await page.route('https://pics.example/**', route => { seen.push(route.request().headers().referer); return route.request().url().includes('bad') ? route.fulfill({ status: 404 }) : route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>' }); });
  await open(page, { src: '- [ ] A ![good](https://pics.example/a.svg)\n- [ ] B ![bad one](https://pics.example/bad.svg)' }, 'tasks');
  await expect(page.locator('.td-picture.is-broken')).toHaveAttribute('alt', 'bad one');
  await expect.poll(() => page.locator('.td-picture[alt=good]').evaluate(node => node.naturalWidth)).toBe(9);
  expect(seen.length).toBe(2); expect(seen.every(value => value === undefined)).toBe(true);
});
test('ticking and dating tasks edits the source, undoably', async ({ page }) => {
  await open(page, { src: '- [ ] One ^a\n- [ ] Two\n', todo: { today: '2027-03-05' } }, 'tasks');
  const box = page.getByRole('checkbox', { name: 'Done: One' });
  await box.check();
  await expect.poll(() => getSource(page)).toBe('- [x] One ^a done:2027-03-05\n- [ ] Two\n');
  await expect(page.locator('#todo-view')).toContainText('1 of 2 done');
  await page.getByRole('button', { name: 'Set due date of Two' }).click();
  await page.locator('#due-date').fill('2027-03-09'); await page.locator('#due-set').click();
  await expect.poll(() => getSource(page)).toBe('- [x] One ^a done:2027-03-05\n- [ ] Two due:2027-03-09\n');
  await page.getByRole('button', { name: /change due date of Two/ }).click();
  await page.locator('#due-clear').click();
  await expect.poll(() => getSource(page)).toBe('- [x] One ^a done:2027-03-05\n- [ ] Two\n');
  await box.uncheck();
  await expect.poll(() => getSource(page)).toBe('- [ ] One ^a\n- [ ] Two\n');
  // Each edit is one undo step.
  const undo = () => page.locator('#source').evaluate(node => node.todoEditor.editor.undo());
  await undo(); expect(await getSource(page)).toBe('- [x] One ^a done:2027-03-05\n- [ ] Two\n');
  await undo(); expect(await getSource(page)).toBe('- [x] One ^a done:2027-03-05\n- [ ] Two due:2027-03-09\n');
});
test('a refused edit says why and leaves the list alone', async ({ page }) => {
  await open(page, { src: '- [ ] Bins every:1w' }, 'tasks');
  const box = page.getByRole('checkbox', { name: 'Done: Bins' });
  await box.click();
  await expect(page.locator('#app-status')).toContainText('Repeating tasks');
  await expect(box).not.toBeChecked(); expect(await getSource(page)).toBe('- [ ] Bins every:1w');
});
test('the format can be chosen', async ({ page }, info) => {
  await open(page, { src: 'x 2027-01-01 Old\nNew +thing' });
  await expect(page.locator('#todo-view')).toHaveAttribute('data-format', 'todotxt');
  if (isPhone(info)) await tab(page, 'Source').click();
  await page.locator('#format').selectOption('gfm');
  await expect(page.locator('#todo-view')).toHaveAttribute('data-format', 'gfm');
});
for (const layout of ['outline', 'board', 'agenda', 'calendar', 'gantt', 'graph', 'capabilities', 'workload', 'progress'])
  test(`the ${layout} view draws every example without errors or overflow`, async ({ page }) => {
    test.slow(); // a dozen page loads
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error' && !/Failed to load resource/.test(message.text())) errors.push(message.text()); });
    await page.route('https://curtcox.github.io/**', route => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>' }));
    await ready(page, './?view=tasks');
    const ids = await page.evaluate(async () => (await import('./src/examples.js')).examples.map(item => item.id));
    for (const id of ids) {
      await page.goto('about:blank'); await ready(page, `./?example=${id}&view=tasks`);
      await page.locator('#layout').selectOption(layout);
      await expect(page.locator('#todo-view')).toHaveAttribute('data-layout', layout);
      const extra = await page.locator('#todo-view').evaluate(node => node.scrollWidth - node.clientWidth);
      expect(extra, `${id} is too wide`).toBeLessThanOrEqual(1);
    }
    expect(errors).toEqual([]);
  });
test('the calendar turns to other months', async ({ page }) => {
  await ready(page, './?example=tasklines-calendar&view=tasks');
  const view = page.locator('#todo-view');
  await expect(view).toContainText('March 2027'); await expect(view.locator('.td-entry')).toHaveCount(7);
  // By keyboard, since Safari does not focus a clicked button.
  await page.getByRole('button', { name: 'Next month' }).focus(); await page.keyboard.press('Enter');
  await expect(view).toContainText('April 2027'); await expect(page.getByRole('button', { name: 'Next month' })).toBeFocused();
  await page.getByRole('button', { name: 'This month' }).click();
  await expect(view).toContainText('March 2027');
});
test('workload and graph say what they show in words', async ({ page }) => {
  await ready(page, './?example=tasklines-workload&view=tasks');
  await expect(page.locator('.td-diagnostics')).toContainText('@ana');
  await page.goto('about:blank'); await ready(page, './?example=tasklines-graph&view=tasks');
  await expect(page.locator('.td-node')).toHaveCount(9);
  await page.locator('.td-as-table summary').click();
  await expect(page.locator('.td-as-table')).toContainText('Buy the food');
});
test('the newer formats are highlighted and can be ticked', async ({ page }) => {
  for (const [src, format, after] of [['* TODO One', 'org', /^\* DONE One\nCLOSED: \[/], ['P:\n\t- One', 'taskpaper', /^P:\n\t- One @done\(/], ['[ ] One', 'xit', /^\[x\] One$/]]) {
    await page.goto('about:blank'); await open(page, { src }, 'tasks');
    await expect(page.locator('#todo-view')).toHaveAttribute('data-format', format);
    await expect.poll(() => page.locator('#source').evaluate(node => node.todoEditor.editor.session.getMode().$id)).toBe(`todo/${format}`);
    await page.getByRole('checkbox', { name: 'Done: One' }).click();
    await expect.poll(() => getSource(page)).toMatch(after);
    await expect(page.getByRole('checkbox', { name: 'Done: One' })).toBeChecked();
  }
});

const more = async (page, id) => { await page.locator('.fk-more').click(); await page.locator(id).click(); };
test('converting says what is lost, replaces the source, and can be undone', async ({ page }) => {
  await open(page, { src: '# Trip\n\n- [/] Pack ^a due:2027-03-09\n- [ ] Go after:a' });
  await more(page, '#convert-open');
  await page.locator('#convert-target').selectOption('tasklines');
  await expect(page.locator('#convert-note')).toContainText('tidied');
  await page.locator('#convert-target').selectOption('todotxt');
  await expect(page.locator('#convert-losses')).toContainText('1 in progress task becomes open');
  await expect(page.locator('#convert-preview')).toHaveValue('Pack id:a due:2027-03-09\nGo after:a\n'.replace('Go after:a', 'Go after:a'));
  await page.locator('#convert-apply').click();
  await expect.poll(() => getSource(page)).toBe('Pack id:a due:2027-03-09\nGo after:a\n');
  await expect(page.locator('#todo-view')).toHaveAttribute('data-format', 'todotxt');
  await page.locator('#source').evaluate(node => node.todoEditor.editor.undo());
  expect(await getSource(page)).toBe('# Trip\n\n- [/] Pack ^a due:2027-03-09\n- [ ] Go after:a');
  await expect(page.locator('#todo-view')).toHaveAttribute('data-format', 'tasklines');
});
test('the web page download stands alone', async ({ page, browser }) => {
  const hostile = '- [x] <img src=x onerror="window.pwned=1"> [l](https://e.org/)\n- [ ] Two due:2027-03-09 ![p](https://pics.example/a.svg)';
  await page.route('https://pics.example/**', route => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>' }));
  await open(page, { src: hostile, todo: { layout: 'outline' } }, 'tasks');
  await expect(page.locator('.td-item')).toHaveCount(2);
  const waiting = page.waitForEvent('download');
  await more(page, '#download-html');
  const file = await waiting;
  expect(file.suggestedFilename()).toBe('todo.html');
  const html = (await import('node:fs')).readFileSync(await file.path(), 'utf8');
  expect(html).not.toMatch(/<script|<button|<img src=x/);
  const other = await browser.newPage();
  await other.route('http://saved.test/', route => route.fulfill({ contentType: 'text/html', body: html }));
  await other.route('https://pics.example/**', route => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>' }));
  await other.goto('http://saved.test/');
  await expect(other.locator('.td-title').first()).toContainText('<img src=x');
  await expect(other.getByRole('checkbox').first()).toBeChecked(); await expect(other.getByRole('checkbox').nth(1)).not.toBeChecked();
  expect(await other.locator('.td-row').first().evaluate(node => getComputedStyle(node).display)).toBe('flex');
  expect(await other.evaluate(() => window.pwned)).toBeUndefined();
  await other.close();
});
test('printing shows only the list', async ({ page }) => {
  await ready(page, './?example=tasklines-graph');
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.td-node').first()).toBeVisible();
  for (const example of ['tasklines-graph', 'tasklines-launch']) {
    await page.emulateMedia({ media: 'screen' }); await page.goto('about:blank'); await ready(page, `./?example=${example}&view=tasks`);
    await page.setViewportSize({ width: 720, height: 900 }); await expect(page.locator('.td-graph-page, .td-gantt')).toBeVisible(); await page.emulateMedia({ media: 'print' });
    expect((await page.locator('.td-graph-page, .td-gantt').boundingBox()).width, example).toBeLessThan(720);
  }
  for (const hidden of ['.fk-header', '#editor-panel', '#layout']) await expect(page.locator(hidden).first()).toBeHidden();
});

test('ticking a task out of view keeps the keyboard in the list', async ({ page }) => {
  await open(page, { src: '- [ ] One\n- [ ] Two\n- [ ] Three', todo: { show: 'todo' } }, 'tasks');
  await page.getByRole('checkbox', { name: 'Done: Two' }).focus();
  await page.keyboard.press('Space');
  await expect(page.locator('.td-item')).toHaveCount(2);
  await expect(page.getByRole('checkbox', { name: 'Done: Three' })).toBeFocused();
});
test('a redraw keeps the scroll and focus of the board, graph and chart', async ({ page }) => {
  await page.setViewportSize({ width: 480, height: 700 });
  const src = `- [ ] Step 1 ^s1 start:2027-03-01 due:2027-03-05\n${Array.from({ length: 9 }, (_, at) => `- [ ] Step ${at + 2} ^s${at + 2} after:s${at + 1} start:2027-0${at % 5 + 4}-01 due:2027-0${at % 5 + 4}-20`).join('\n')}`;
  await open(page, { src, todo: { layout: 'board', today: '2027-03-05' } }, 'tasks');
  for (const [layout, name] of [['board', '.td-board'], ['graph', '.td-graph'], ['gantt', '.td-gantt-chart']]) {
    await page.locator('#layout').selectOption(layout);
    const part = page.locator(name);
    await expect(part).toBeVisible();
    await part.evaluate(node => { node.dataset.old = 'yes'; node.scrollLeft = 60; node.focus(); });
    await page.locator('#show').evaluate(node => { node.value = 'todo'; node.dispatchEvent(new Event('change', { bubbles: true })); });
    await expect(page.locator(`${name}[data-old]`)).toHaveCount(0);
    expect(await part.evaluate(node => node.scrollLeft), layout).toBe(60);
    if (layout !== 'board') await expect(part).toBeFocused();
    await page.locator('#show').selectOption('all');
    await expect(page.locator('#todo-view')).toHaveAttribute('data-show', 'all');
  }
});
test('calendar entries and tables lead to the source by keyboard', async ({ page }) => {
  await open(page, { src: '- [ ] One ^a\n- [ ] Two due:2027-03-09 after:a', todo: { layout: 'calendar', today: '2027-03-05' } }, 'tasks');
  await page.getByRole('button', { name: /^Two/ }).focus(); await page.keyboard.press('Enter');
  await expect(page.locator('#editor-panel')).toBeVisible();
  await tab(page, 'Tasks').click(); await page.locator('#layout').selectOption('graph');
  await page.getByText('As a table').click();
  await expect(page.getByRole('button', { name: 'Show “Two” in source' })).toBeVisible();
});
