import { TriangleAlert } from 'lucide-react';
import type { CaseMessages } from '@/types/case';
import type { Hint, HintKind } from '@/utils/caseHints';

const messageOf = {
  noExpected: 'hintNoExpected',
  severalActions: 'hintSeveralActions',
  vague: 'hintVague',
  condition: 'hintCondition',
  checkInStep: 'hintCheckInStep',
} as const satisfies Record<HintKind, keyof CaseMessages>;

/** For a text box's `description`, which screen readers read with the box. */
export default function WritingHints({ hints, messages }: { hints: Hint[]; messages: CaseMessages }) {
  return hints.map(({ kind, word = '' }) => (
    <span key={kind} className="flex items-center gap-1 text-warning-700 dark:text-warning">
      <TriangleAlert size={12} className="shrink-0" aria-hidden />
      {messages[messageOf[kind]].replace('{word}', () => word)}
    </span>
  ));
}
