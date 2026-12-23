// Serves the app for tests/browser/lists.spec.js on 127.0.0.1:4182, set up to use the kit's fake
// devicebasedauth.org frame from the same server's other address (localhost). Test fixture only.
import http from 'node:http';
import { serve } from '../../vendor/fragment-kit-v0.12.0/tools/serve.mjs';
const FRAME = 'http://localhost:4182/vendor/fragment-kit-v0.12.0/testing/fixtures/fake-dba/frame/v1/';
const CHANGES = {
  '/': [['frame-src https://devicebasedauth.org', 'frame-src http://localhost:4182']],
  '/src/app-config.js': [['https://devicebasedauth.org/frame/v1.6/', FRAME], [/("https:\/\/curtcox\.github\.io\/todo\/": \{\s*"dba": true)/, '"http://127.0.0.1:4182/": {},$1']],
};
// hashbin.org charges a cent for a small list, however long it is kept; the fake charges by the month.
CHANGES[new URL(FRAME).pathname + 'frame.js'] = [['createFakeHashbin()', 'createFakeHashbin({ centsPerMonth: 1 / 24 })']];
const { url } = await serve({ port: 0 });
http.createServer(async (request, response) => {
  try {
    const path = new URL(request.url, url).pathname, from = await fetch(new URL('.' + path, url));
    let body = Buffer.from(await from.arrayBuffer());
    for (const [find, put] of CHANGES[path] ?? []) { const text = body.toString(), next = text.replace(find, put); if (next === text) throw new Error(`Nothing to replace in ${path}.`); body = Buffer.from(next); }
    response.writeHead(from.status, { 'Content-Type': from.headers.get('content-type') ?? 'text/plain', 'Cache-Control': 'no-cache' }); response.end(body);
  } catch (error) { response.writeHead(500); response.end(error.message); }
}).listen(4182, '127.0.0.1');
