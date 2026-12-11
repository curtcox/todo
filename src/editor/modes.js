// Ace syntax modes, one per format, built from Ace's own text mode. Token names
// follow the TextMate scopes Ace themes color.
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
      { token: ['text', 'constant.numeric'], regex: String.raw`(\s)((?:due|start|done|created|est|every|free|away):${VALUE})` },
      { token: ['text', 'variable'], regex: String.raw`(\s)((?:after|needs|gives|can|who):${VALUE})` },
      { token: ['text', 'support.function'], regex: String.raw`(\s)(\^[A-Za-z][\w-]*)` },
      { token: ['text', 'string'], regex: String.raw`(\s)(#[A-Za-z][\w-]*)` },
      { token: ['text', 'keyword'], regex: String.raw`(\s)(!(?:high|low))(?=\s|$)` },
      { defaultToken: 'text' },
    ],
    fence: [{ token: 'comment', regex: '^\\s*(?:```|~~~)\\s*$', next: 'start' }, { defaultToken: 'comment' }],
  },
};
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
