import { Chip } from '@heroui/react';
import { testRunStatus } from '@/config/selection';
import type { RunStatusMessages } from '@/types/status';

type Props = { state: number; messages: RunStatusMessages };

/** A run's state: a coloured dot and its name. */
export default function RunStateChip({ state, messages }: Props) {
  const { uid, color } = testRunStatus[state];
  return (
    <Chip size="sm" variant="dot" color={color} classNames={{ base: 'border-1 border-divider' }}>
      {messages[uid]}
    </Chip>
  );
}
