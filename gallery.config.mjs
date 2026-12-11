import { examples } from './src/examples.js';
export default {
  catalog: examples,
  baseURL: process.env.GALLERY_BASE_URL ?? 'http://127.0.0.1:4180/',
  output: 'covers',
  dependencies: ['src/app.js', 'src/style.css', 'src/config.js', 'src/examples.js', 'src/document.js', 'src/formats/registry.js', 'src/render.js'],
  async renderCover(page, example) {
    await page.goto(new URL('?example=' + example.id, this.baseURL).href);
    await page.waitForSelector('body[data-ready="true"]');
    await page.waitForFunction(() => document.getElementById('todo-view').getAttribute('aria-busy') === 'false');
    return page.locator('#preview-panel');
  },
};
