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
    expect(Math.abs(whole - await width(shown))).toBeLessThan(3);
    await expect.poll(() => new URL(page.url()).searchParams.get('view')).toBe(view);
  }
  await page.reload(); await page.locator('body[data-ready="true"]').waitFor();
  await expect(tab(page, 'Tasks')).toHaveAttribute('aria-selected', 'true');
  await tab(page, 'Split').click();
  await expect.poll(() => new URL(page.url()).searchParams.has('view')).toBe(false);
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
  await expect(page.locator('#todo-view')).toContainText('<b>bold</b>');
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
  page.on('request', request => { const url = new URL(request.url()); if (url.protocol.startsWith('http') && url.origin !== own) external.push(url.href); });
  await ready(page);
  await expect(page.locator('#todo-view')).toHaveAttribute('aria-busy', 'false');
  expect(external).toEqual([]);
});
