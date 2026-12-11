import { examples } from './src/examples.js';
import fs from 'node:fs';
const files = dir => fs.readdirSync(new URL(dir, import.meta.url), { recursive: true, withFileTypes: true }).filter(file => file.isFile()).map(file => `${file.parentPath}/${file.name}`.slice(new URL('.', import.meta.url).pathname.length)).sort();
export default {
  catalog: examples,
  baseURL: process.env.GALLERY_BASE_URL ?? 'http://127.0.0.1:4180/',
  output: 'covers',
  dependencies: [...files('src'), ...files('images')],
  async renderCover(page, example) {
    // Examples name pictures at the deployed address; draw this copy's own.
    await page.route('https://curtcox.github.io/todo/images/**', route => route.fulfill({ path: new URL('.' + new URL(route.request().url()).pathname.replace('/todo', ''), import.meta.url).pathname }));
    await page.goto(new URL('?example=' + example.id, this.baseURL).href);
    await page.waitForSelector('body[data-ready="true"]');
    await page.waitForFunction(() => document.getElementById('todo-view').getAttribute('aria-busy') === 'false');
    await page.locator('#todo-view img').evaluateAll(images => Promise.all(images.map(image => { image.loading = 'eager'; return image.complete || new Promise(done => { image.onload = image.onerror = done; }); })));
    return page.locator('#preview-panel');
  },
};
