// Format id → parser, loaded when first needed. Parsers are DOM-free:
// parse(src) → { title, sections, tasks, people, diagnostics }.
const LOADERS = {
  tasklines: async () => (await import('./markdown/flavors.js')).tasklines,
};
export const loadParser = id => LOADERS[id]();
