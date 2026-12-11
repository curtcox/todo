// Fragment Kit contract adapter for Todo (see the kit's docs/tooling.md).
import { getSource, setSource } from '../tests/browser/editor.js';
export default {
  ready: 'body[data-ready="true"]', editor: '#source', status: '#app-status', draftKey: 'todo:document',
  kitURL: './vendor/fragment-kit-v0.8.1/src/index.js', example: 'tasklines-basic', tabs: ['Source', 'Tasks'], cachePrefix: 'todo-',
  offlineAsset: 'src/app.js',
  configureHashBin: async (context, clientId) => {
    await context.route('**/src/app-config.js', async route => {
      const response = await route.fetch();
      await route.fulfill({ response, body: (await response.text()).replace(/"hashbinClientId": "[^"]*"/, `"hashbinClientId": ${JSON.stringify(clientId)}`) });
    });
  },
  build: async (page, doc, canonical = false) => page.evaluate(async ({ doc, canonical }) => {
    const { urlState, config } = await import('./src/config.js');
    return urlState.build(doc, canonical ? { url: config.canonicalOrigin } : {}).href;
  }, { doc, canonical }),
  getDocument: page => page.evaluate(async () => {
    const { type } = await import('./src/config.js');
    return type.normalize({ src: document.getElementById('source').todoEditor.value });
  }),
  // The source editor is Ace; edits go through its own input, read through its document.
  getSource, edit: setSource,
  openMore: async page => { await page.locator('.fk-more').click(); },
};
