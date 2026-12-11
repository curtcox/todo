// The Tasks panel as one standalone web page: what is drawn now, plus the app's
// styles. Links and pictures keep the URLs the views already checked.
export async function standalonePage(view, title) {
  const css = await (await fetch(new URL('./style.css', import.meta.url))).text();
  const page = document.implementation.createHTMLDocument(title), clone = page.importNode(view, true), main = page.createElement('main');
  const meta = attributes => { const node = page.createElement('meta'); for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value); return node; };
  const style = page.createElement('style');
  style.textContent = `${css}\n.todo-view, .td-graph { overflow: visible; max-height: none; }`;
  page.documentElement.lang = 'en';
  page.head.prepend(meta({ charset: 'utf-8' }), meta({ 'http-equiv': 'Content-Security-Policy', content: "default-src 'none'; img-src https: data:; style-src 'unsafe-inline'" }), meta({ name: 'viewport', content: 'width=device-width, initial-scale=1' }));
  page.head.append(style);
  clone.removeAttribute('aria-busy');
  for (const node of clone.querySelectorAll('.td-goto, .is-unset, .td-calendar-nav button')) node.remove();
  // Nothing on the page works, so nothing should look as if it does.
  for (const button of clone.querySelectorAll('button')) { const span = page.createElement('span'); span.className = button.className; span.append(...button.childNodes); button.replaceWith(span); }
  for (const box of clone.querySelectorAll('input')) { const on = view.querySelector(`[data-tick="${box.dataset.tick}"]`)?.checked; box.disabled = true; if (on) box.setAttribute('checked', ''); }
  for (const node of clone.querySelectorAll('*')) for (const name of Object.keys(node.dataset)) delete node.dataset[name];
  main.append(clone); page.body.append(main);
  return `<!DOCTYPE html>\n${page.documentElement.outerHTML}\n`;
}
