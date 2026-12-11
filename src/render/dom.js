import { checkImageURL } from '../model/images.js';
// The only way rendered views create DOM. Text always becomes text nodes;
// attributes come from an allowlist; links and images are re-checked here even
// though the model already validated them. No innerHTML anywhere in rendering.
const ATTRIBUTES = new Set(['role', 'title', 'alt', 'datetime', 'tabindex', 'type', 'colspan', 'scope', 'loading', 'referrerpolicy', 'decoding', 'id', 'lang', 'value', 'max', 'name', 'for', 'open', 'min']);
export function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'className') node.className = value;
    else if (key === 'dataset') Object.assign(node.dataset, value);
    else if (key === 'vars') for (const [name, css] of Object.entries(value)) node.style.setProperty(name, css);
    else if (key === 'href') { const safe = safeLink(value); if (safe) { node.href = safe; node.rel = 'noopener noreferrer'; node.target = '_blank'; } }
    else if (key === 'src') { const checked = checkImageURL(value); if (checked.ok) node.src = checked.url; }
    else if (key.startsWith('aria-') || ATTRIBUTES.has(key)) node.setAttribute(key, String(value));
    else throw new Error(`Attribute not allowed in rendered views: ${key}`);
  }
  for (const child of children.flat(Infinity)) if (child !== null && child !== undefined && child !== false) node.append(child instanceof Node ? child : String(child));
  return node;
}
function safeLink(value) {
  try { const url = new URL(value); return ['https:', 'http:', 'mailto:'].includes(url.protocol) ? url.href : null; } catch { return null; }
}
export function image({ url, alt }, className) {
  // src comes last: WebKit starts loading as soon as it is set.
  const node = h('img', { referrerpolicy: 'no-referrer', loading: 'lazy', decoding: 'async', alt: alt || '', className, src: url });
  node.addEventListener('error', () => { node.classList.add('is-broken'); node.title = `Image failed to load: ${alt || url}`; }, { once: true });
  return node;
}
// SVG shapes, from numbers and fixed class names; text only as text nodes.
const SHAPE_ATTRIBUTES = new Set(['class', 'viewBox', 'width', 'height', 'x', 'y', 'x1', 'x2', 'y1', 'y2', 'cx', 'cy', 'r', 'rx', 'd', 'role', 'text-anchor', 'aria-label', 'aria-hidden']);
export function s(tag, props = {}, ...children) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(props)) {
    if (!SHAPE_ATTRIBUTES.has(key)) throw new Error(`Attribute not allowed in drawings: ${key}`);
    node.setAttribute(key, String(value));
  }
  node.append(...children.flat(Infinity).filter(child => child !== null && child !== undefined));
  return node;
}
