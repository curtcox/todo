// Format id → parser, loaded when first needed. Parsers are DOM-free:
// parse(src) → { title, sections, tasks, people, diagnostics }.
const markdown = () => import('./markdown/flavors.js');
const LOADERS = {
  tasklines: async () => (await markdown()).tasklines,
  gfm: async () => (await markdown()).gfm,
  obsidian: async () => (await markdown()).obsidian,
  todotxt: async () => (await import('./todotxt/parse.js')).todotxt,
};
export const loadParser = id => LOADERS[id]();
