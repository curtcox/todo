// Format id → parser, loaded when first needed. Parsers are DOM-free:
// parse(src) → { title, sections, tasks, people, diagnostics }.
const markdown = () => import('./markdown/flavors.js');
const LOADERS = {
  tasklines: async () => (await markdown()).tasklines,
  gfm: async () => (await markdown()).gfm,
  obsidian: async () => (await markdown()).obsidian,
  todotxt: async () => (await import('./todotxt/parse.js')).todotxt,
  org: async () => (await import('./org/parse.js')).org,
  taskpaper: async () => (await import('./taskpaper/parse.js')).taskpaper,
  xit: async () => (await import('./xit/parse.js')).xit,
  ical: async () => (await import('./ical/parse.js')).ical,
  mermaid: async () => (await import('./mermaid/parse.js')).mermaid,
};
export const loadParser = id => LOADERS[id]();
