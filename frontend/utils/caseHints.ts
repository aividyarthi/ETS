export type HintKind = 'noExpected' | 'severalActions' | 'vague' | 'condition' | 'checkInStep';
export type Hint = { kind: HintKind; word?: string };
export type StepHints = { step: Hint[]; result: Hint[] };

const VERB =
  '(?:open|click|tap|press|select|choose|enter|change|delete|remove|add|edit|create|save|submit|upload|download|close|go|navigate|log in|log out|sign in|sign out|scroll|fill|wait|refresh|reload|enable|disable)(?![-\\w])';
const STARTS_WITH_ACTION = new RegExp(`^\\s*(?:${VERB}|(?:type|set|search)\\b)`, 'i');
// lower case only: "Save and Close" is a button's name
const NEXT_IN_SENTENCE = new RegExp(`(?:,|\\band|\\bthen)\\s+${VERB}`);
const NEXT_SENTENCE = new RegExp(`(?:\\.\\s+|\\n\\s*)${VERB}`, 'i');
const LIST_MARKER = /^[ \t]*(?:\d+[.)]|[-*•])[ \t]+/gm;

// "successfully" is left out: common, and mostly harmless
const VAGUE =
  /\b(?:quickly|slowly|properly|correctly|appropriate|appropriately|normally|reasonable|as expected|works fine|etc|and so on)\b/i;
const CHECK = /^\s*(?:(?:verify|ensure)\b|(?:check|confirm)\s+(?:that|if|whether)\b)/i;
const CHECK_IF = /\b(?:check|verify|confirm|ensure|see|ask(?:s|ed)?)\s+if\b/gi;
const CONDITION = /\b(?:if|depending on)\b/i;

/** Quoted text is a label or something to say, not the author's wording. An apostrophe is no quote: it touches a letter on its left. */
const withoutQuotes = (text: string) => text.replace(/"[^"]*"|“[^”]*”|‘.*?’(?!\w)|(^|[^\w])'[^\n]*?'(?!\w)/g, '$1""');

const vague = (text: string): Hint[] => {
  const found = withoutQuotes(text).match(VAGUE);
  return found ? [{ kind: 'vague', word: found[0] }] : [];
};

const hasSeveralActions = (text: string) =>
  STARTS_WITH_ACTION.test(text) && (NEXT_IN_SENTENCE.test(text) || NEXT_SENTENCE.test(text));

/** What is weak in one step, by the box it belongs to. English only. */
export function stepHints(step: string, result: string): StepHints {
  if (!step.trim()) return { step: [], result: vague(result) };
  const wording = withoutQuotes(step.replace(LIST_MARKER, ''));
  const isCheck = CHECK.test(wording);
  const hints: Hint[] = [];
  if (isCheck && !result.trim()) hints.push({ kind: 'checkInStep' });
  if (hasSeveralActions(wording)) hints.push({ kind: 'severalActions' });
  hints.push(...vague(step));
  if (CONDITION.test(wording.replace(CHECK_IF, ''))) hints.push({ kind: 'condition' });
  return { step: hints, result: isCheck && !result.trim() ? [] : expectedHints(result) };
}

/** The same for the one expected result of a case without steps. */
export function expectedHints(expected: string | null): Hint[] {
  return expected?.trim() ? vague(expected) : [{ kind: 'noExpected' }];
}
