// Draws the document into the Tasks panel. Phase 1 shows the source as plain
// text; the task model and its views replace this. Source text is only ever
// inserted as text, never as markup.
export function renderView(model, container) {
  const text = document.createElement('pre');
  text.className = 'td-text';
  text.textContent = model.src;
  container.replaceChildren(text);
  container.dataset.format = model.format;
}
