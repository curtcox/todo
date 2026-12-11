import { test, expect } from '@playwright/test';
import { getSource } from './editor.js';
const ready = async (page, href) => { await page.goto(href); await page.locator('body[data-ready="true"]').waitFor(); await expect(page.locator('#todo-view')).toHaveAttribute('aria-busy', 'false'); };
// The paste route needs no key or network: prepare the prompt, paste a reply.
async function reply(page, output) {
  await page.locator('#ask-open').evaluate(button => button.click());
  await page.getByLabel('Describe a change').fill('Change it');
  await expect(page.getByLabel('Change model')).toHaveValue(/^paste:/);
  await page.getByRole('button', { name: 'Copy prompt', exact: true }).click();
  await expect(page.locator('#ask-dialog [data-fk-primary-status]')).toContainText('Prompt ready');
  await page.getByLabel('Paste model reply').fill(JSON.stringify(output));
  await page.getByRole('button', { name: 'Review pasted reply' }).click();
}
test('a proposal is previewed without its pictures, then accepted and undone', async ({ page, context }) => {
  const remote = [];
  await context.route('https://**', route => { remote.push(route.request().url()); return route.abort(); });
  await ready(page, './?example=gfm-basic');
  const before = await getSource(page);
  await reply(page, { summary: '<img src=https://evil.example/track> tea', edits: [{ path: '/src', find: '- [ ] Water the plants', replace: '- [ ] Water the plants\n- [ ] Buy tea ![tea](https://evil.example/tea.png)' }],
    settings: { todo: { format: 'auto', layout: 'board', show: 'all', today: '2027-03-05', weekStart: 1 } } });
  const preview = page.locator('#ask-dialog .td-proposal');
  await expect(preview).toContainText('Buy tea');
  await expect(page.locator('#ask-dialog')).toContainText('7 tasks, 1 picture (shown after accepting)');
  await expect(preview.locator('.td-tick').first()).toBeDisabled();
  expect(await page.locator('#ask-dialog img').count()).toBe(0);
  expect(remote).toEqual([]); expect(await getSource(page)).toBe(before);
  await page.locator('#ai-accept').click();
  await expect.poll(() => getSource(page)).toContain('Buy tea');
  await expect(page.locator('#layout')).toHaveValue('board');
  await page.getByRole('button', { name: 'Undo AI change' }).click();
  await expect.poll(() => getSource(page)).toBe(before);
});
test('bad replies are refused', async ({ page }) => {
  await ready(page, './?example=gfm-basic');
  const before = await getSource(page);
  await reply(page, { summary: 'x', edits: [{ path: '/src', find: 'Nothing like this', replace: 'y' }] });
  await expect(page.locator('#ai-accept')).toBeHidden();
  await page.getByLabel('Paste model reply').fill('not JSON');
  await page.getByRole('button', { name: 'Review pasted reply' }).click();
  await expect(page.locator('#ai-accept')).toBeHidden();
  expect(await getSource(page)).toBe(before);
});
test('nothing is sent to a model by opening a link or the Ask dialog', async ({ page, context }) => {
  const calls = [];
  await context.route('https://**', route => { calls.push(route.request().url()); return route.abort(); });
  await ready(page, './?example=gfm-basic');
  await page.locator('#ask-open').evaluate(button => button.click());
  await page.getByLabel('Describe a change').fill('Secret plans');
  await page.waitForTimeout(500);
  expect(calls).toEqual([]);
});
test('a sign-in code is taken off the address, even when its popup is gone', async ({ page }) => {
  await page.goto('./?code=secret&state=abc'); await page.locator('body[data-ready="true"]').waitFor();
  expect(page.url()).not.toContain('secret');
  await expect(page.locator('#app-status')).toContainText('sign-in');
});
