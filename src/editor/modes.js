// Ace syntax modes, one per format, built from Ace's own text mode. Token names
// follow the TextMate scopes Ace themes color.
import { TASK_FIELDS, WORD_FIELDS } from '../formats/fields.js';
// Fields with one value, a date or a length of time, are colored as numbers; those that list names, as names.
const one = WORD_FIELDS.filter(key => !TASK_FIELDS[key][2]).join('|'), many = WORD_FIELDS.filter(key => TASK_FIELDS[key][2]).join('|');
const VALUE = String.raw`(?:"[^"\n]*"|[^\s"])+`;
export const RULES = {
  tasklines: {
    start: [
      { token: 'comment', regex: '^\\s*(?:```|~~~).*$', next: 'fence' },
      { token: 'markup.heading', regex: String.raw`^#{1,6}\s.*$` },
      { token: ['text', 'comment'], regex: String.raw`^(\s*(?:[-*+]|\d+[.)])\s+)(\[[xX-]\](?=\s))` },
      { token: ['text', 'keyword'], regex: String.raw`^(\s*(?:[-*+]|\d+[.)])\s+)(\[[ /]\](?=\s))` },
      { token: ['text', 'support.function'], regex: String.raw`^(\s*(?:[-*+]|\d+[.)])\s+)(@[\w-]+)` },
      { token: 'markup.underline', regex: String.raw`!?\[[^\]\n]*\]\([^)\s]+\)|https?:\/\/[^\s)]+` },
      { token: ['text', 'constant.numeric'], regex: String.raw`(\s)((?:${one}|free|away):${VALUE})` },
      { token: ['text', 'variable'], regex: String.raw`(\s)((?:${many}|can|ref):${VALUE})` },
      { token: ['text', 'support.function'], regex: String.raw`(\s)(\^[A-Za-z][\w-]*)` },
      { token: ['text', 'string'], regex: String.raw`(\s)(#[A-Za-z][\w-]*)` },
      { token: ['text', 'keyword'], regex: String.raw`(\s)(!(?:high|low))(?=\s|$)` },
      { defaultToken: 'text' },
    ],
    fence: [{ token: 'comment', regex: '^\\s*(?:```|~~~)\\s*$', next: 'start' }, { defaultToken: 'comment' }],
  },
  todotxt: {
    start: [
      { token: 'comment', regex: '^x .*$' },
      { token: 'keyword', regex: String.raw`^\([A-Z]\)(?=\s)` },
      { token: 'markup.underline', regex: String.raw`https?:\/\/\S+` },
      { token: 'constant.numeric', regex: String.raw`\b(?:${one}|t|rec|pri):\S+|\b\d{4}-\d\d-\d\d\b` },
      { token: 'variable', regex: String.raw`\b(?:${many}|id|p|img):\S+` },
      { token: 'string', regex: String.raw`(?<=\s)[+@]\S+` },
      { defaultToken: 'text' },
    ],
  },
  org: {
    start: [
      { token: 'comment', regex: '^\\s*#\\+BEGIN_.*$', caseInsensitive: true, next: 'block' },
      { token: ['markup.heading', 'comment', 'markup.heading'], regex: String.raw`^(\*+\s+)((?:DONE|CANCELL?ED|KILL)\b)(.*)$` },
      { token: ['markup.heading', 'keyword', 'markup.heading'], regex: String.raw`^(\*+\s+)([A-Z][A-Z_-]+\b)(.*)$` },
      { token: 'markup.heading', regex: String.raw`^\*+\s.*$` },
      { token: 'comment', regex: String.raw`^\s*#(?:\+|\s).*$` },
      { token: 'constant.numeric', regex: String.raw`\b(?:CLOSED|DEADLINE|SCHEDULED):|[<[]\d{4}-\d\d-\d\d[^\]>]*[\]>]` },
      { token: 'variable', regex: String.raw`^\s*:[A-Za-z_-]+:` },
      { token: ['text', 'comment'], regex: String.raw`^(\s*(?:[-+]|\d+[.)])\s+)(\[[xX]\](?=\s))` },
      { token: ['text', 'keyword'], regex: String.raw`^(\s*(?:[-+]|\d+[.)])\s+)(\[[ -]\](?=\s))` },
      { token: 'markup.underline', regex: String.raw`\[\[[^\]\n]+\](?:\[[^\]\n]+\])?\]|https?:\/\/\S+` },
      { defaultToken: 'text' },
    ],
    block: [{ token: 'comment', regex: '^\\s*#\\+END_.*$', caseInsensitive: true, next: 'start' }, { defaultToken: 'comment' }],
  },
  taskpaper: {
    start: [
      { token: 'comment', regex: String.raw`^\s*-\s.*\s@(?:done|cancell?ed)\b.*$` },
      { token: 'markup.heading', regex: String.raw`^\s*(?!-\s)\S.*:(?=(?:\s+@\S+)*\s*$)` },
      { token: 'markup.underline', regex: String.raw`https?:\/\/[^\s)]+` },
      { token: 'constant.numeric', regex: String.raw`(?<=\s)@(?:${one}|defer)\([^)]*\)` },
      { token: 'variable', regex: String.raw`(?<=\s)@(?:${many}|id)\([^)]*\)` },
      { token: 'string', regex: String.raw`(?<=\s)@[\w.-]+(?:\([^)]*\))?` },
      { token: 'keyword', regex: String.raw`^\s*-(?=\s)` },
      { defaultToken: 'text' },
    ],
  },
  xit: {
    start: [
      { token: 'comment', regex: String.raw`^\[[x~]\](?: .*)?$` },
      { token: ['keyword', 'invalid'], regex: String.raw`^(\[[ @?]\])( +[.!]+(?=\s))` },
      { token: 'keyword', regex: String.raw`^\[[ @?]\]` },
      { token: 'constant.numeric', regex: String.raw`-> \d{4}[-/\dWQ]*` },
      { token: 'string', regex: String.raw`#[\w-]+(?:=(?:"[^"\n]*"|'[^'\n]*'|[\w-]*))?` },
      { token: 'markup.heading', regex: String.raw`^[^\s[].*$` },
      { defaultToken: 'text' },
    ],
  },
  mermaid: {
    start: [
      { token: 'comment', regex: '^\\s*%%.*$' },
      { token: 'markup.heading', regex: String.raw`^\s*(?:gantt|section|title)\b.*$` },
      { token: 'keyword', regex: String.raw`^\s*(?:dateFormat|axisFormat|excludes|includes|todayMarker|tickInterval|inclusiveEndDates)\b` },
      { token: 'constant.numeric', regex: String.raw`\d{4}-\d\d-\d\d|\b\d+(?:ms|[smhdwMy])\b` },
      { token: 'variable', regex: String.raw`\b(?:done|active|crit|milestone|after|until)\b(?=[\w\s,-]*(?:,|$))` },
      { defaultToken: 'text' },
    ],
  },
  ical: {
    start: [
      { token: 'markup.heading', regex: '^(?:BEGIN|END):.*$' },
      { token: 'comment', regex: '^(?:UID|DTSTAMP|VERSION|PRODID)[;:].*$' },
      { token: ['keyword', 'text', 'constant.numeric'], regex: String.raw`^(DUE|DTSTART|COMPLETED|CREATED|DURATION|RRULE)([^:]*:)(.*)$` },
      { token: 'keyword', regex: '^[A-Z][A-Z0-9-]*(?=[;:])' },
      { defaultToken: 'text' },
    ],
  },
};
// GitHub and Obsidian lists share Tasklines' highlighting.
RULES.gfm = RULES.obsidian = RULES.tasklines;
// Ace modes for each format, plus plain text for unknown ones.
export function createModes(ace) {
  const { Mode: TextMode } = ace.require('ace/mode/text');
  const { TextHighlightRules } = ace.require('ace/mode/text_highlight_rules');
  const modes = {};
  for (const [id, rules] of Object.entries(RULES)) {
    function HighlightRules() { this.$rules = structuredClone(rules); this.normalizeRules(); }
    HighlightRules.prototype = Object.create(TextHighlightRules.prototype);
    function Mode() { TextMode.call(this); this.HighlightRules = HighlightRules; }
    Mode.prototype = Object.create(TextMode.prototype);
    Mode.prototype.$id = `todo/${id}`;
    modes[id] = new Mode();
  }
  modes.text = new TextMode();
  return modes;
}
