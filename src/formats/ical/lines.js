// iCalendar content lines (RFC 5545): unfolded, with their place in the source.
export function readLines(src) {
  const lines = [];
  let offset = 0, number = 0;
  for (const raw of src.split('\n')) {
    const text = raw.replace(/\r$/, ''), from = offset;
    offset += raw.length + 1; number++;
    const next = Math.min(offset, src.length);
    if (/^[ \t]/.test(text) && lines.length) { const last = lines.at(-1); last.text += text.slice(1); Object.assign(last, { to: from + text.length, next, endLine: number }); }
    else if (text) lines.push({ text, from, to: from + text.length, next, line: number, endLine: number });
  }
  return lines.map(line => ({ ...line, ...readLine(line.text) }));
}
function readLine(text) {
  const params = {}, name = /^[A-Za-z0-9-]+/.exec(text)?.[0] ?? '';
  let at = name.length;
  for (;;) {
    const match = /^;([A-Za-z0-9-]+)=((?:"[^"]*"|[^";:,])*(?:,(?:"[^"]*"|[^";:,])*)*)/.exec(text.slice(at));
    if (!match) break;
    params[match[1].toUpperCase()] = match[2].replaceAll('"', ''); at += match[0].length;
  }
  return { name: name.toUpperCase(), params, head: text.slice(0, at), value: text[at] === ':' ? text.slice(at + 1) : '' };
}
export const unescape = text => text.replace(/\\([\;,nN])/g, (_, char) => char === 'n' || char === 'N' ? '\n' : char);
export const escape = text => text.replace(/([\;,])/g, '\\$1').replace(/\r?\n/g, '\\n');
export const textList = text => [...text.matchAll(/(?:\\.|[^,\\])+/g)].map(([item]) => unescape(item).trim()).filter(Boolean);
// Lines are folded at 75 bytes, never within a character.
export function fold(text) {
  const encoder = new TextEncoder();
  let out = '', used = 0;
  for (const char of text) { const size = encoder.encode(char).length; if (used + size > 74) { out += '\n '; used = 1; } out += char; used += size; }
  return out;
}
