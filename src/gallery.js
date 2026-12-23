import { mountGallery } from '../vendor/fragment-kit-v0.12.1/src/index.js';
import { urlState } from './config.js';
import { examples } from './examples.js';
const links = { build: doc => urlState.build(doc, { url: new URL('./', location.href).href }) };
mountGallery({ container: document.getElementById('gallery'), catalog: examples, urlState: links });
document.body.dataset.ready = 'true';
