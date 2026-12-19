import { createDialog, element } from '../ui/dialog.js';
import { button, field, money, showError } from '../connect/ui/common.js';
import { createConnectPanel } from '../connect/ui/consent.js';
import { documentName, namedLink } from '../core/named-link.js';
import { textChanges } from '../core/merge.js';

const CONSENT = 'named:consent';
const ROUNDS = 5; // how often one Save starts over because the name keeps moving
const SHOWN = 20;

/** Lines that arrived and left, for "what came in". An app can describe its own documents better. */
export function describeChanges(before, after) {
  const { added, removed } = textChanges(before.src, after.src);
  const lines = [...added.filter(line => line.trim()).map(line => `Added: ${line.trim()}`), ...removed.filter(line => line.trim()).map(line => `Removed: ${line.trim()}`)];
  return lines.length > SHOWN ? [...lines.slice(0, SHOWN), `… and ${lines.length - SHOWN} more`] : lines;
}

/**
 * Save, load and share documents by name, in a container the app provides. Nothing is contacted until a click.
 *
 * `getDocument()` returns the editor's document and `show(doc, {name, why})` puts one in the editor (`why` is
 * `loaded`, `combined` or `chosen`); the app keeps Back or undo working. `link` is the page address named links
 * start from. `describe(before, after)` lists what a side changed, as lines of text, and may be async.
 */
export function createNamedPanel({ named, services, storage, container, getDocument, show, link, noun = 'document', describe = describeChanges,
  document = globalThis.document, clipboard = globalThis.navigator?.clipboard, onDone = () => {} }) {
  const section = element('section', null, { className: 'fk-connect fk-named', 'aria-label': `Named ${noun}s` }, document);
  container.append(section);
  if (!named) {
    section.append(element('p', services?.reason ?? `Named ${noun}s are not available here.`, { className: 'fk-connect-status' }, document));
    return { section, open() {}, refresh() {}, destroy() { section.remove(); } };
  }
  const hashbin = services.hosts?.hashbin ?? 'hashbin.org';
  const node = (tag, text, attributes) => element(tag, text, attributes, document);
  const row = (...children) => { const div = node('div', null, { className: 'fk-connect-actions' }); div.append(...children); return div; };
  const path = name => `/${name}`;
  const status = node('p', '', { role: 'status', className: 'fk-connect-status' });
  const ask = node('div', null, { className: 'fk-named-ask', role: 'group', 'aria-label': 'Confirm', hidden: '' });
  const heading = node('p', '', { className: 'fk-named-current' });
  const name = field('Name', { autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', 'aria-label': `Name of the ${noun}`, placeholder: '/groceries', maxlength: '64' }, document);
  const say = text => { status.textContent = text; };
  const clear = () => { ask.hidden = true; ask.replaceChildren(); };
  let busy = false, invitation = null, waiting = null;

  /** An alert the person must dismiss, over everything else. */
  function alertDialog(title, id) {
    const alert = createDialog(title, { document, id, onClose: () => setTimeout(() => alert.destroy()) });
    alert.dialog.setAttribute('role', 'alertdialog');
    alert.dialog.classList.add('fk-named-alert');
    return alert;
  }
  const lines = (label, items) => { const list = node('ul', null, { 'aria-label': label }); list.append(...items.map(text => node('li', text))); return list; };
  const person = by => by.you ? 'You, on another device or tab,' : by.label ? `“${by.label}”` : `The ${noun}’s owner`;
  const when = at => at && Number.isFinite(Date.parse(at)) ? ` on ${new Date(at).toLocaleString()}` : '';

  /* Connection: consent once, then this device stays approved until it is forgotten or the approval ends. */
  const wanted = () => JSON.stringify(services.describe().destinations.map(({ origin, actions }) => [origin, actions]));
  const consented = () => { try { return storage.getItem(CONSENT) === wanted(); } catch { return false; } };
  async function connected() {
    if ((await services.status()).connected) return true;
    if (!consented()) return false;
    await services.connect({ consented: true });
    return true;
  }
  /** Run one action at a time. Without a connection it asks for one, then carries on with what was asked. */
  async function act(label, work) {
    if (busy) return;
    busy = true; clear(); section.setAttribute('aria-busy', 'true');
    for (const control of section.querySelectorAll('button, input')) if (!control.disabled) { control.disabled = true; control.dataset.fkHeld = ''; }
    say(label);
    try {
      if (await connected()) await work();
      else { waiting = [label, work]; say('Connect this device first. You do this once.'); connection.open(); }
    } catch (error) { showError(status, error, document); }
    finally {
      busy = false; section.removeAttribute('aria-busy');
      for (const control of section.querySelectorAll('[data-fk-held]')) { control.disabled = false; delete control.dataset.fkHeld; }
      refresh();
    }
  }
  function chosen() {
    const value = documentName(name.input.value);
    if (value) { name.input.value = path(value); return value; }
    say('Use a name like /groceries: letters, numbers, dots and dashes.'); name.input.focus(); return null;
  }
  function confirm(text, label, run, other) {
    ask.hidden = false;
    const go = button(label, () => { clear(); run(); }, document, { className: 'fk-connect-confirm' });
    ask.replaceChildren(node('p', text), row(go, ...(other ? [button(other[0], () => { clear(); other[1](); }, document)] : []), button('Cancel', () => { clear(); say('Cancelled.'); }, document)));
    say(''); queueMicrotask(() => go.focus());
  }

  /* Saving */
  const samePayload = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  async function save(target, options = {}, round = 0, cameIn = null) {
    const doc = getDocument(), result = await named.save(target, doc, options);
    const still = () => samePayload(getDocument(), doc);
    if (result.status === 'new') {
      confirm(`${path(target)} is a new name on your HashBin account. Creating it costs ${money(result.cost)}: ${result.months} months of the name and this first version. Later saves cost a cent or so each. Anyone who gets a saved version's address can read it.`,
        `Create ${path(target)} for ${money(result.cost)}`, () => void act('Creating…', () => save(target, { create: true, confirmedCost: result.cost })));
      return;
    }
    if (result.status === 'price') {
      confirm(`This version costs ${money(result.cost)} to save.`, `Save for ${money(result.cost)}`, () => void act('Saving…', () => save(target, { confirmedCost: result.cost }, round, cameIn)));
      return;
    }
    if (result.status === 'changed') {
      if (round >= ROUNDS) { say(`${path(target)} keeps changing. Your changes are here and not saved; try again in a moment.`); return; }
      // Typed while the answer was on its way: look again with what is there now.
      if (!still()) return save(target, options, round + 1, cameIn);
      if (!result.clean) { conflict(target, result, options); return; }
      const changes = await describe(result.base, result.theirs);
      if (!still()) return save(target, options, round + 1, cameIn);
      named.adopt(result, result.merged);
      show(result.merged, { name: target, why: 'combined' });
      say('Combining…');
      return save(target, options, round + 1, { by: result.by, at: result.at, changes: [...(cameIn?.changes ?? []), ...changes] });
    }
    if (!still()) named.changed(getDocument());
    if (cameIn) {
      const alert = alertDialog(`${path(target)} had changed`, 'fk-named-merged');
      alert.body.append(node('p', `${person(cameIn.by)} saved ${path(target)}${when(cameIn.at)}, after you loaded it. Nothing was lost: both sets of changes were combined and saved.`));
      if (cameIn.changes.length) alert.body.append(node('h3', 'What came in'), lines('What came in', cameIn.changes));
      alert.body.append(row(button('OK', () => alert.dialog.close(), document)));
      alert.open();
      say(`Saved ${path(target)}, combined with changes made elsewhere.`);
    } else say(result.status === 'same' ? `${path(target)} already holds exactly this.` : result.created ? `Created ${path(target)} and saved it.` : `Saved ${path(target)}.`);
    onDone({ action: 'saved', name: target });
  }

  /** Two versions that cannot be combined without someone deciding. Nothing has been saved. */
  function conflict(target, result, options) {
    const alert = alertDialog(`${path(target)} needs you to choose`, 'fk-named-conflict');
    const settle = async (doc, why) => {
      alert.dialog.close();
      named.adopt(result, doc); show(doc, { name: target, why });
      await act('Saving…', () => save(target, options));
    };
    const pick = prefer => async () => { try { await settle(await result.settle(prefer), 'chosen'); } catch (error) { alert.dialog.close(); showError(status, error, document); } };
    alert.body.append(node('p', result.known
      ? `${person(result.by)} saved ${path(target)}${when(result.at)}, after you loaded it. ${result.reason ?? 'You both changed the same things.'} Nothing has been saved yet.`
      : `${path(target)} already holds a version that yours was not made from, saved ${result.by.you ? 'by you' : `by ${person(result.by)}`}${when(result.at)}. Nothing has been saved yet.`));
    const pair = (mine, theirs) => {
      const both = node('div', null, { className: 'fk-named-pair' });
      for (const [label, text] of [['Yours', mine], ['Theirs', theirs]]) { const side = node('div'); side.append(node('h3', label), node('pre', text || '(removed)', { 'aria-label': label, tabindex: '0' })); both.append(side); }
      return both;
    };
    if (result.conflicts.length) for (const clash of result.conflicts) alert.body.append(pair(clash.mine.join('\n'), clash.theirs.join('\n')));
    else alert.body.append(pair(result.mine.src, result.theirs.src));
    if (result.conflicts.length) alert.body.append(node('p', 'Changes that do not clash are combined whichever you choose.'));
    const hand = button('Edit by hand…', async () => {
      let start;
      try { start = await result.settle('both'); } catch (error) { alert.dialog.close(); showError(status, error, document); return; }
      const editor = field('Edit, then save. Where you both changed something, yours comes first, then theirs.', { 'aria-label': 'Combined text', rows: '14', spellcheck: 'false' }, document, 'textarea');
      editor.input.value = start.src;
      alert.body.replaceChildren(editor.label, row(
        button(`Save to ${path(target)}`, () => void settle({ ...start, src: editor.input.value }, 'chosen'), document, { className: 'fk-connect-confirm' }),
        button('Not now', () => alert.dialog.close(), document)));
      editor.input.focus();
    }, document);
    alert.body.append(row(button('Keep mine', pick('mine'), document), button('Keep theirs', pick('theirs'), document), hand, button('Not now', () => alert.dialog.close(), document)));
    say(`${path(target)} was changed elsewhere, and the two versions could not be combined. Not saved.`);
    alert.open();
  }

  /* Loading */
  async function load(target) {
    const before = getDocument(), opened = await named.open(target);
    const put = () => { show(opened.doc, { name: target, why: 'loaded' }); opened.attach(); name.input.value = path(target); say(`Loaded ${path(target)}${opened.alias.changedAt ? `, last saved${when(opened.alias.changedAt)}` : ''}.`); onDone({ action: 'loaded', name: target }); };
    const current = named.current;
    if (!samePayload(getDocument(), before) || (current?.changed && !samePayload(opened.doc, before))) {
      confirm(`You have changes to ${path(current?.name ?? target)} that are not saved. Loading ${path(target)} replaces what is in the editor.`, 'Load anyway', () => { put(); refresh(); },
        current?.name === target ? ['Save, combining both', () => void act('Saving…', () => save(target))] : undefined);
      return;
    }
    put();
  }
  const loadButton = button('Load', () => { const target = chosen(); if (target) void act(`Loading ${path(target)}…`, () => load(target)); }, document);
  const saveButton = button('Save', () => { const target = chosen(); if (target) void act(`Saving ${path(target)}…`, () => save(target)); }, document);
  name.input.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); loadButton.click(); } });
  name.input.addEventListener('input', () => { clear(); });

  const mine = node('ul', null, { className: 'fk-named-list', 'aria-label': `My ${noun}s` });
  const listButton = button(`My ${noun}s`, () => void act('Looking…', async () => {
    const names = await named.list();
    mine.replaceChildren(...names.map(item => { const entry = node('li'); entry.append(button(path(item.name), () => { name.input.value = path(item.name); void act(`Loading ${path(item.name)}…`, () => load(item.name)); }, document), ...(item.shared ? [' shared with you'] : [])); return entry; }));
    say(names.length ? `${names.length} name${names.length === 1 ? '' : 's'} on your account.` : `No names yet. Type one, such as /groceries, and choose Save.`);
  }), document);

  /* Sharing */
  const copy = (label, text) => button(label, async event => { try { await clipboard.writeText(text); event.target.textContent = 'Copied'; } catch { say('Copying is not allowed here. Select the text and copy it.'); } }, document);
  const shown = (label, value) => { const item = field(label, { readonly: '', 'aria-label': label }, document); item.input.value = value; return item.label; };
  const sharing = node('details', null, { className: 'fk-named-sharing' }), people = node('div');
  sharing.append(node('summary', 'Share, people and earlier versions'), people);
  async function inspect(target) {
    const alias = await named.get(target), parts = [], plain = shown('Link for your own devices', namedLink(link, target));
    parts.push(node('p', alias.role === 'owner' ? `${path(target)} is yours${alias.paidThrough ? `, paid until ${new Date(alias.paidThrough).toLocaleDateString()}` : ''}.` : `${path(target)} belongs to someone else, who shared it with you.`),
      plain, row(copy('Copy link', namedLink(link, target))));
    if (alias.role === 'owner') {
      const list = node('ul', null, { 'aria-label': 'People', className: 'fk-connect-list' });
      list.append(...alias.members.map(member => { const entry = node('li', `${member.label} `); entry.append(button('Remove', () => confirm(`Remove “${member.label}” from ${path(target)}? They keep any version they already loaded.`, 'Remove', () => void act('Removing…', async () => { await named.removeMember(target, member.id); await inspect(target); say(`Removed “${member.label}”.`); })), document, { 'aria-label': `Remove ${member.label}` })); return entry; }));
      parts.push(node('h3', 'People'), alias.members.length ? list : node('p', 'Only your account can open it.'),
        row(button('Invite someone…', () => void act('Making an invitation…', async () => {
          const invite = await named.invite(target), address = namedLink(link, target, invite.invite);
          people.replaceChildren(node('h3', `Invitation to ${path(target)}`),
            node('p', 'Send the link and the code separately, for example the link by email and the code by text message. Together they let one account load and change this, so the code is never in the link. They work once, for 7 days.'),
            shown('Invitation link', address), row(copy('Copy link', address)), shown('Code', invite.code), row(copy('Copy code', invite.code)));
          say('Invitation made. The code is shown only now.');
        }), document)));
    } else parts.push(row(button(`Leave ${path(target)}…`, () => confirm(`Leave ${path(target)}? You will need a new invitation to come back.`, 'Leave', () => void act('Leaving…', async () => { await named.remove(target); people.replaceChildren(); say(`You left ${path(target)}.`); })), document)));
    if (alias.history.length) {
      const list = node('ul', null, { 'aria-label': 'Earlier versions', className: 'fk-connect-list' });
      list.append(...alias.history.map(version => { const entry = node('li', `${version.at ? new Date(version.at).toLocaleString() : 'Earlier'} · ${version.by.you ? 'you' : version.by.label ?? 'owner'} `);
        entry.append(button('Put in editor', () => void act('Loading…', async () => { const doc = await named.version(version.cid); show(doc, { name: target, why: 'chosen' }); named.changed(doc); say(`An earlier version is in the editor. ${path(target)} is unchanged until you save.`); }), document)); return entry; }));
      parts.push(node('h3', 'Earlier versions'), list);
    }
    people.replaceChildren(...parts);
  }
  const inspectButton = button('Show people and versions', () => { const target = chosen(); if (target) void act('Looking…', async () => { await inspect(target); say(''); }); }, document);
  sharing.insertBefore(inspectButton, people);

  /* An invitation someone opened */
  const joining = node('div', null, { className: 'fk-named-join', hidden: '' });
  const code = field('Code you were given', { autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', 'aria-label': 'Code you were given', maxlength: '20' }, document);
  const label = field('Your name, as the others will see it', { autocomplete: 'nickname', 'aria-label': 'Your name, as the others will see it', maxlength: '40' }, document);
  const joinText = node('p');
  joining.append(node('h3', 'You were invited'), joinText, code.label, label.label, row(button('Join', () => {
    const target = chosen(), invite = invitation;
    if (!target || !invite) return;
    if (!code.input.value.trim() || !label.input.value.trim()) { say('Type the code and your name.'); (code.input.value.trim() ? label : code).input.focus(); return; }
    void act('Joining…', async () => {
      await named.join(invite, code.input.value, label.input.value, { name: target });
      invitation = null; code.input.value = ''; joining.hidden = true;
      await load(target);
    });
  }, document, { className: 'fk-connect-confirm' })));

  const account = node('details', null, { className: 'fk-named-account' });
  account.append(node('summary', 'Connection and cost'), node('p', `Named ${noun}s are kept on ${hashbin}, on your account. Saving a new version costs up to ${money(named.confirmUpTo)}, taken from your balance there; anything dearer asks first. Loading is free.`));
  section.append(heading, joining, name.label, row(loadButton, saveButton, listButton), ask, status, mine, sharing, account);
  const connection = createConnectPanel({ services, container: account, document,
    paidNote: `Saving a new version costs up to ${money(named.confirmUpTo)} each time without asking again. Anything dearer, and creating a name, shows its price first.`,
    onError(error) { waiting = null; showError(status, error, document); },
    onChange(on) {
      try { if (on) storage.setItem(CONSENT, wanted()); else storage.removeItem(CONSENT); } catch {}
      const next = on ? waiting : null; waiting = null;
      if (next) void act(...next); else say(on ? 'Connected.' : 'Disconnected.');
    } });

  function refresh() {
    const current = named.current;
    heading.textContent = current ? `Open now: ${path(current.name)}${current.role === 'member' ? ', shared with you' : ''}. ${current.changed ? 'You have changes that are not saved.' : 'No unsaved changes.'}` : `This ${noun} has no name yet.`;
  }
  refresh();
  return {
    section, refresh,
    /** Fill in what a named link said. Nothing is contacted: the person chooses Load or Join. */
    open({ name: target, invite = null } = {}) {
      clear(); invitation = invite; joining.hidden = !invite;
      if (target) name.input.value = path(target); else if (named.current && !name.input.value) name.input.value = path(named.current.name);
      if (invite) { joinText.textContent = `Someone shared a ${noun} they call ${path(target)} with you. Type the code they gave you. It will be on your account under the name below, which you can change.`; say(''); }
      else if (target) say(`Choose Load to open ${path(target)} from your account.`);
      refresh();
    },
    save() { const target = named.current?.name; if (!target) return false; name.input.value = path(target); void act(`Saving ${path(target)}…`, () => save(target)); return true; },
    destroy() { connection.destroy(); section.remove(); },
  };
}
