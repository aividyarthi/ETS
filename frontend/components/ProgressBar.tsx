import { RESULT_ORDER, testRunCaseStatus } from '@/config/selection';
import { runCaseStatusColors } from '@/src/app/[locale]/projects/[projectId]/runs/[runId]/RunCaseStatus';
import type { TestRunCaseStatusMessages } from '@/types/status';

type Props = { counts: Record<number, number>; total: number; labels: TestRunCaseStatusMessages };

/** A run's results as one coloured bar; each part names its result and count. */
export default function ProgressBar({ counts, total, labels }: Props) {
  return (
    <div className="flex h-2 w-32 rounded-full overflow-hidden bg-default-100">
      {RESULT_ORDER.map((status) => (
        <div
          key={status}
          title={`${labels[testRunCaseStatus[status].uid]}: ${counts[status] ?? 0}`}
          style={{
            width: `${total ? ((counts[status] ?? 0) / total) * 100 : 0}%`,
            backgroundColor: runCaseStatusColors[status],
          }}
        />
      ))}
    </div>
  );
}
