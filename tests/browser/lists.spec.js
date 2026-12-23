import { test, expect } from '@playwright/test';
import { getSource, setSource } from './editor.js';

// Named lists against the kit's fake devicebasedauth.org frame and fake HashBin
// (lists-server.mjs). Nothing here reaches a real service.
const HOST = 'localhost:4182', FRAME = `http://${HOST}/vendor/fragment-kit-v0.12.0/testing/fixtures/fake-dba/frame/v1/`;
const list = (...items) => ['# Groceries', '', ...items.map(item => item.startsWith('- ') ? item : `- [ ] ${item}`)].join('\n') + '\n';
const BASE = list('Milk', 'Eggs', 'Bread');
const fake = page => page.frames().find(frame => frame.url() === FRAME);
const isPhone = info => Boolean(info.project.use.isMobile);
test.use({ baseURL: 'http://127.0.0.1:4182/' });
test.skip(() => Boolean(process.env.TODO_BASE_URL), 'Needs the local fakes.');

async function setUp(page, context) {
  const outside = [];
  // The first example's pictures are on the deployed site.
  await context.route(/^https:/, route => { if (!route.request().url().startsWith('https://curtcox.github.io/todo/images/')) outside.push(route.request().url()); return route.abort(); });
  await context.route('https://256t.us/**', async route => {
    const cid = new URL(route.request().url()).pathname.slice(1);
    const data = await fake(page)?.evaluate(id => { const item = window.fakeServices['hashbin.org'].content.get(id); return item && [...item.data]; }, cid);
    return data ? route.fulfill({ body: Buffer.from(data), headers: { 'access-control-allow-origin': '*' } }) : route.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' } });
  });
  return outside;
}
const ready = async (page, href = './') => { await page.goto(href); await page.locator('body[data-ready="true"]').waitFor(); };
const dialog = page => page.getByRole('dialog', { name: 'Lists' });
const said = page => dialog(page).getByRole('status').first();
async function openLists(page) {
  await page.locator('#lists-open').click(); await expect(dialog(page)).toBeVisible();
}
const close = page => dialog(page).getByRole('button', { name: 'Close' }).click();
async function write(page, text, info) { if (isPhone(info)) await page.getByRole('tab', { name: 'Source', exact: true }).click(); await setSource(page, text); }
async function create(page, info, text = BASE) {
  await ready(page); await write(page, text, info); await openLists(page);
  await dialog(page).getByLabel('Name of the list').fill('/Groceries');
  await dialog(page).getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('dialog', { name: 'Connect services' }).getByRole('button', { name: 'Allow and connect' }).click();
  await page.frameLocator(`iframe[title="${HOST}"]`).getByRole('button', { name: 'Approve (fake)' }).click();
  await dialog(page).getByRole('button', { name: /^Create \/groceries for / }).click();
  await expect(said(page)).toHaveText('Created /groceries and saved it.');
}
/** Another device, or another account called `by`, saves `src`. */
const elsewhere = async (page, src, by = null) => {
  const { cid, text } = await page.evaluate(async src => { const { computeCID } = await import('./vendor/fragment-kit-v0.12.0/src/index.js'); const { urlState, type } = await import('./src/config.js'); const text = urlState.documents.serialize(type.normalize({ src })); return { cid: await computeCID(text), text }; }, src);
  await fake(page).evaluate(({ cid, text, by }) => { const bin = window.fakeServices['hashbin.org']; bin.content.set(cid, { data: new TextEncoder().encode(text), months: 1 }); bin.move('groceries', cid, by); }, { cid, text, by });
};
const kept = page => fake(page).evaluate(() => { const bin = window.fakeServices['hashbin.org']; return JSON.parse(new TextDecoder().decode(bin.content.get(bin.aliases.get('groceries').cid).data)).src; });

test('a list is saved by name, changed, and loaded back', async ({ page, context }, info) => {
  const outside = await setUp(page, context); await create(page, info);
  expect(await kept(page)).toBe(BASE);
  await expect(page.locator('#lists-open')).toHaveText('/groceries');
  await close(page); await write(page, BASE + '- [ ] Tea\n', info);
  await expect(page.locator('#lists-open')).toHaveText('/groceries •');
  await openLists(page);
  await dialog(page).getByRole('button', { name: 'Load', exact: true }).click();
  await dialog(page).getByRole('button', { name: 'Load anyway' }).click();
  await expect(said(page)).toContainText('Loaded /groceries');
  expect(await getSource(page)).toBe(BASE);
  await close(page);
  await page.goBack(); await expect.poll(() => getSource(page)).toBe(BASE + '- [ ] Tea\n');
  await expect(page.locator('#lists-open')).toHaveText('Lists');
  await page.goForward(); await expect.poll(() => getSource(page)).toBe(BASE);
  await expect(page.locator('#lists-open')).toHaveText('/groceries');
  await page.reload(); await page.locator('body[data-ready="true"]').waitFor();
  await expect(page.locator('#lists-open')).toHaveText('/groceries');
  expect(outside).toEqual([]);
});

test('changes made elsewhere to other tasks are combined, saved, and reported', async ({ page, context }, info) => {
  await setUp(page, context); await create(page, info); await close(page);
  await elsewhere(page, list('- [x] Milk', 'Eggs', 'Bread', 'Rice'), 'Ben');
  await write(page, list('Milk', 'Six eggs', 'Bread'), info);
  await openLists(page); await dialog(page).getByRole('button', { name: 'Save', exact: true }).click();
  const alert = page.getByRole('alertdialog', { name: '/groceries had changed' });
  await expect(alert).toContainText('“Ben” saved /groceries');
  await expect(alert.getByRole('list', { name: 'What came in' }).getByRole('listitem')).toHaveText(['Done: Milk', 'Added: Rice']);
  await alert.getByRole('button', { name: 'OK' }).click();
  const both = list('- [x] Milk', 'Six eggs', 'Bread', 'Rice');
  expect(await getSource(page)).toBe(both); expect(await kept(page)).toBe(both);
});

test('changes to the same task wait for a choice and overwrite nothing', async ({ page, context }, info) => {
  await setUp(page, context); await create(page, info); await close(page);
  const theirs = list('Goat milk', 'Eggs', 'Bread', 'Rice');
  await elsewhere(page, theirs, 'Ben'); await write(page, list('Oat milk', 'Eggs', 'Bread'), info);
  await openLists(page); await dialog(page).getByRole('button', { name: 'Save', exact: true }).click();
  const alert = page.getByRole('alertdialog', { name: '/groceries needs you to choose' });
  await expect(alert.getByLabel('Yours')).toHaveText('- [ ] Oat milk');
  await expect(alert.getByLabel('Theirs')).toHaveText('- [ ] Goat milk');
  expect(await kept(page)).toBe(theirs);
  await alert.getByRole('button', { name: 'Keep mine' }).click();
  await expect(said(page)).toContainText('Saved /groceries');
  expect(await kept(page)).toBe(list('Oat milk', 'Eggs', 'Bread', 'Rice'));
  expect(await getSource(page)).toBe(list('Oat milk', 'Eggs', 'Bread', 'Rice'));
});

test('a merge that would break the list is not made: both versions are shown with the reason', async ({ page, context }, info) => {
  await setUp(page, context); await create(page, info, list('- [ ] Shop ^shop', 'Cook', 'Eat')); await close(page);
  await elsewhere(page, list('Cook', 'Eat')); await write(page, list('- [ ] Shop ^shop', 'Cook', '- [ ] Eat after:shop'), info);
  await openLists(page); await dialog(page).getByRole('button', { name: 'Save', exact: true }).click();
  const alert = page.getByRole('alertdialog', { name: '/groceries needs you to choose' });
  await expect(alert).toContainText('You, on another device or tab, saved /groceries');
  await expect(alert).toContainText('No task is named “shop”');
  await alert.getByRole('button', { name: 'Keep theirs' }).click();
  await expect(said(page)).toContainText('/groceries');
  expect(await getSource(page)).toBe(list('Cook', 'Eat'));
});

test('a link to a list asks before contacting anything, and a broken one says so', async ({ page, context }) => {
  const outside = await setUp(page, context);
  await ready(page, './#n1.groceries');
  await expect(dialog(page).getByLabel('Name of the list')).toHaveValue('/groceries');
  await expect(said(page)).toHaveText('Choose Load to open /groceries from your account.');
  expect([outside, await page.locator('iframe').count()]).toEqual([[], 0]);
  await page.goto('about:blank'); await ready(page, `./#n1.groceries~${'i'.repeat(16)}.${'s'.repeat(40)}`);
  await expect(dialog(page).getByText('You were invited')).toBeVisible();
  expect([outside, await page.locator('iframe').count()]).toEqual([[], 0]);
  await page.goto('about:blank'); await ready(page, './#n1.No%20such');
  await expect(page.locator('#app-status')).toContainText('Invalid link to a named document.');
});

test('where lists are not enabled, the dialog says so', async ({ page }) => {
  await ready(page, 'http://127.0.0.1:4180/'); await openLists(page);
  await expect(dialog(page)).toContainText('Services are not enabled for this deployment.');
});
