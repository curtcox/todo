import { MAX_BYTES } from './bytes.js';
import { validateSelfHostedConfig } from './self-hosted.js';
import { registerConfig } from './runtime-context.js';
import { validateAppsConfig } from './apps.js';

export function safeURL(value, base) {
  const url = new URL(value, base);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error('Expected an HTTP(S) URL.');
  return url;
}
export function createConfig(input, { document = globalThis.document } = {}) {
  if (!input) input = JSON.parse(document?.getElementById('fragment-kit-config')?.textContent || '{}');
  for (const key of ['slug', 'name', 'storagePrefix', 'canonicalOrigin', 'recoveryOrigin', 'repo', 'docs', 'gallery', 'documentType']) {
    if (typeof input[key] !== 'string' || !input[key].trim()) throw new Error(`Missing app config: ${key}.`);
  }
  if (!/^[a-z0-9][a-z0-9-]*$/.test(input.slug) || !/^[\w.-]+:?$/.test(input.storagePrefix)) throw new Error('Invalid app slug or storage prefix.');
  if (!/^[\w.-]+\/[\w.-]+$/.test(input.repo)) throw new Error('Invalid GitHub repository.');
  const canonicalOrigin = safeURL(input.canonicalOrigin).href;
  const recoveryOrigin = safeURL(input.recoveryOrigin).href;
  for (const href of [canonicalOrigin, recoveryOrigin]) {
    const url = new URL(href);
    if (url.search || url.hash || !url.pathname.endsWith('/')) throw new Error('App origins must end with / and have no query or fragment.');
  }
  const maxBytes = input.maxBytes ?? MAX_BYTES;
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) throw new Error('Invalid maxBytes.');
  const hashbin = validateHashbinConfig(input.hashbin);
  const frozen = Object.freeze({ ...input, hashbin, ai: validateAiConfig(input.ai), p2pmfa: validateP2pmfaConfig(input.p2pmfa), selfHosted: validateSelfHostedConfig(input.selfHosted), apps: validateAppsConfig(input.apps), feedback: validateFeedbackConfig(input.feedback), canonicalOrigin, recoveryOrigin, maxBytes,
    hashbinClientId: input.hashbinClientId ?? document?.querySelector('meta[name="hashbin-client-id"]')?.content ?? '',
    docs: safeURL(input.docs, canonicalOrigin).href, gallery: safeURL(input.gallery, canonicalOrigin).href,
    storagePrefix: input.storagePrefix.replace(/:$/, ''),
    allowedHosts: Object.freeze([...new Set([new URL(hashbin.serviceBase).hostname, new URL(hashbin.contentBase).hostname, new URL(canonicalOrigin).hostname, new URL(recoveryOrigin).hostname])]) });
  registerConfig(frozen, document);
  return frozen;
}
export function redirectUri(config, href = globalThis.location?.href ?? config.recoveryOrigin) {
  const here = new URL(href), canonical = new URL(config.canonicalOrigin);
  return here.origin === canonical.origin && here.pathname.startsWith(canonical.pathname) ? config.canonicalOrigin : config.recoveryOrigin;
}
export function isAppURL(input, config) {
  let url;
  try { url = safeURL(input); } catch { return false; }
  return [config.canonicalOrigin, config.recoveryOrigin].some(base => {
    const expected = new URL(base);
    return url.origin === expected.origin && [expected.pathname, expected.pathname + 'index.html'].includes(url.pathname);
  });
}

export const HASHBIN_SERVICE_BASE = 'https://hashbin.org/';
export const HASHBIN_CONTENT_BASE = 'https://256t.us/';

/**
 * `hashbin: { serviceBase, contentBase }`: the HashBin instance that publishes and resolves names,
 * and the 256t origin that serves content. Each is an HTTPS origin with no port, path, query or
 * fragment, so saved links on it parse as CIDs. Undefined fields mean hashbin.org and 256t.us.
 */
export function validateHashbinConfig(hashbin) {
  if (hashbin === undefined) hashbin = {};
  if (!hashbin || typeof hashbin !== 'object' || Array.isArray(hashbin) || Object.keys(hashbin).some(k => !['serviceBase', 'contentBase'].includes(k))) throw new Error('Invalid HashBin configuration field.');
  const base = (value, fallback, key) => {
    if (value === undefined) return fallback;
    if (typeof value !== 'string') throw new Error(`Invalid HashBin ${key}.`);
    let url;
    try { url = safeURL(value); } catch { throw new Error(`Invalid HashBin ${key}.`); }
    if (url.protocol !== 'https:' || url.port || url.pathname !== '/' || url.search || url.hash || value.includes('?') || value.includes('#')) throw new Error(`HashBin ${key} must be an HTTPS origin with no port, path, query or fragment.`);
    return url.href;
  };
  return Object.freeze({ serviceBase: base(hashbin.serviceBase, HASHBIN_SERVICE_BASE, 'serviceBase'), contentBase: base(hashbin.contentBase, HASHBIN_CONTENT_BASE, 'contentBase') });
}

/**
 * `p2pmfa: { check, signedLinks, origin }`: links out to the P2PMFA app (app.p2pmfa.org unless `origin` names
 * another instance's exact HTTPS origin) from a click. No requests, no consent, no keys. Undefined means off.
 */
export function validateP2pmfaConfig(p2pmfa) {
  if (p2pmfa === undefined) return undefined;
  if (!p2pmfa || typeof p2pmfa !== 'object' || Array.isArray(p2pmfa) || Object.keys(p2pmfa).some(k => !['check', 'signedLinks', 'origin'].includes(k))) throw new Error('Invalid P2PMFA configuration field.');
  for (const key of ['check', 'signedLinks']) if (p2pmfa[key] !== undefined && typeof p2pmfa[key] !== 'boolean') throw new Error(`P2PMFA ${key} must be boolean.`);
  let origin = 'https://app.p2pmfa.org';
  if (p2pmfa.origin !== undefined) {
    let url;
    try { url = safeURL(p2pmfa.origin); } catch { throw new Error('Invalid P2PMFA origin.'); }
    if (url.protocol !== 'https:' || url.pathname !== '/' || url.search || url.hash || ![url.origin, url.origin + '/'].includes(p2pmfa.origin)) throw new Error('P2PMFA origin must be an exact HTTPS origin with no path.');
    origin = url.origin;
  }
  return Object.freeze({ check: p2pmfa.check === true, signedLinks: p2pmfa.signedLinks === true, origin });
}

/**
 * `feedback`: enabled by default for every Fragment Kit app so users can submit
 * bug reports and feature requests unless the app explicitly suppresses it (`feedback: false`
 * or `{ enabled: false }`).
 */
export function validateFeedbackConfig(feedback) {
  if (feedback === undefined || feedback === true) return Object.freeze({ enabled: true });
  if (feedback === false) return Object.freeze({ enabled: false });
  if (!feedback || typeof feedback !== 'object' || Array.isArray(feedback)) throw new Error('Invalid feedback configuration.');
  const allowed = ['enabled', 'appVersion', 'supportEmail', 'subethaTopic', 'webhookUrl', 'webhookHeaders', 'captureConsole', 'captureErrors', 'captureNetwork'];
  if (Object.keys(feedback).some(k => !allowed.includes(k))) throw new Error('Invalid feedback configuration field.');
  const out = { enabled: feedback.enabled !== false };
  for (const key of ['enabled', 'captureConsole', 'captureErrors', 'captureNetwork']) {
    if (feedback[key] !== undefined && typeof feedback[key] !== 'boolean') throw new Error(`Feedback ${key} must be boolean.`);
    if (feedback[key] !== undefined) out[key] = feedback[key];
  }
  if (feedback.appVersion !== undefined) {
    if (typeof feedback.appVersion !== 'string' || !feedback.appVersion.trim() || feedback.appVersion.length > 120) throw new Error('Invalid feedback appVersion.');
    out.appVersion = feedback.appVersion.trim();
  }
  if (feedback.supportEmail !== undefined) {
    if (typeof feedback.supportEmail !== 'string' || (feedback.supportEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(feedback.supportEmail.trim()))) throw new Error('Invalid feedback supportEmail.');
    out.supportEmail = feedback.supportEmail.trim();
  }
  if (feedback.subethaTopic !== undefined) {
    if (typeof feedback.subethaTopic !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*(?::[a-z0-9]+(?:-[a-z0-9]+)*)?$/.test(feedback.subethaTopic)) throw new Error('Invalid feedback subethaTopic.');
    out.subethaTopic = feedback.subethaTopic;
  }
  if (feedback.webhookUrl !== undefined) {
    if (typeof feedback.webhookUrl !== 'string') throw new Error('Invalid feedback webhookUrl.');
    const url = safeURL(feedback.webhookUrl);
    if (url.hash || (url.protocol !== 'https:' && !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))) throw new Error('Feedback webhookUrl must be HTTPS (or HTTP loopback for development) with no fragment.');
    out.webhookUrl = url.href;
  }
  if (feedback.webhookHeaders !== undefined) {
    if (!feedback.webhookHeaders || typeof feedback.webhookHeaders !== 'object' || Array.isArray(feedback.webhookHeaders)) throw new Error('Invalid feedback webhookHeaders.');
    const headers = {};
    for (const [k, v] of Object.entries(feedback.webhookHeaders)) {
      if (typeof v !== 'string' || !/^[A-Za-z0-9-]+$/.test(k) || k.length > 64 || v.length > 512) throw new Error('Invalid feedback webhook header.');
      if (/^(?:authorization|cookie|set-cookie|x-api-key|proxy-authorization)$/i.test(k)) throw new Error('Feedback webhookHeaders must not contain credentials.');
      headers[k] = v;
    }
    out.webhookHeaders = Object.freeze(headers);
  }
  return Object.freeze(out);
}

/** Validate AI configuration without loading the opt-in AI entry point. */
export function validateAiConfig(ai) {
  if (ai === undefined) return undefined;
  const plain = value => value && typeof value === 'object' && !Array.isArray(value);
  const only = (value, allowed) => {
    if (!plain(value) || Object.keys(value).some(k => !allowed.includes(k))) throw new Error('Invalid AI configuration field.');
  };
  const endpoint = value => {
    if (typeof value !== 'string') throw new Error('Missing AI endpoint.');
    const url = safeURL(value);
    if (url.search || url.hash || !url.pathname.endsWith('/') || (url.protocol !== 'https:' && !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))) throw new Error('Invalid AI deployment URL.');
    return url;
  };
  only(ai, ['deployments', 'routes', 'defaults', 'models', 'layout', 'maxBytes', 'budget']);
  if (!plain(ai.deployments)) throw new Error('AI deployments are required.');
  for (const [base, deployment] of Object.entries(ai.deployments)) {
    endpoint(base); only(deployment, ['connection', 'host', 'url']);
    if (!['direct', 'host', 'gateway'].includes(deployment.connection)) throw new Error('Invalid AI connection.');
    if (deployment.connection === 'host') {
      const host = endpoint(deployment.host);
      if (host.origin === new URL(base).origin) throw new Error('AI host needs a separate origin.');
    } else if (deployment.host !== undefined) throw new Error('Unexpected AI host.');
    if (deployment.connection === 'gateway') endpoint(deployment.url);
    else if (deployment.url !== undefined) throw new Error('Unexpected AI gateway.');
  }
  if (!Array.isArray(ai.routes) || !ai.routes.length || new Set(ai.routes).size !== ai.routes.length || ai.routes.some(r => !['openrouter', 'openai', 'anthropic', 'gemini', 'local', 'browser', 'paste'].includes(r))) throw new Error('Invalid AI routes.');
  if (ai.defaults !== undefined) {
    only(ai.defaults, ['generate', 'decide']);
    for (const value of Object.values(ai.defaults)) if (typeof value !== 'string' || !value.includes(':')) throw new Error('Invalid AI default model.');
  }
  if (ai.layout !== undefined && !['ask-first', 'tabs', 'dialog'].includes(ai.layout)) throw new Error('Invalid AI layout.');
  if (ai.maxBytes !== undefined && (!Number.isSafeInteger(ai.maxBytes) || ai.maxBytes < 1 || ai.maxBytes > MAX_BYTES)) throw new Error('Invalid AI maxBytes.');
  if (ai.models !== undefined && !Array.isArray(ai.models)) throw new Error('Invalid AI models.');
  if (ai.budget !== undefined) {
    only(ai.budget, ['total', 'day', 'month']);
    if (Object.values(ai.budget).some(n => !Number.isFinite(n) || n < 0)) throw new Error('Invalid AI budget.');
  }
  return Object.freeze(structuredClone(ai));
}
