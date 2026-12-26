import { useState } from 'react';
import { Switch } from '@heroui/react';
import { useItemRef } from '../../ProjectKeyProvider';
import RunCaseStatus, { runCaseStatusColors } from '../../runs/[runId]/RunCaseStatus';
import { testRunCaseStatus } from '@/config/selection';
import { PlanOverviewType, PlansMessages } from '@/types/plan';
import { TestRunCaseStatusMessages } from '@/types/status';

type Props = {
  grid: PlanOverviewType['failureGrid'];
  runNames: Map<number, string>;
  messages: PlansMessages;
  runCaseStatusMessages: TestRunCaseStatusMessages;
};

/** One row per run (newest first), one column per case (worst first); each cell is the case's status in that run. */
export default function FailureGrid({ grid, runNames, messages, runCaseStatusMessages }: Props) {
  const itemRef = useItemRef();
  const [hidePassed, setHidePassed] = useState(false);
  const cases = hidePassed ? grid.cases.filter((c) => c.failCount > 0) : grid.cases;
  const label = (status: number | null) =>
    status === null ? messages.notInRun : runCaseStatusMessages[testRunCaseStatus[status].uid];

  return (
    <div className="flex flex-col gap-2">
      <Switch size="sm" isSelected={hidePassed} onValueChange={setHidePassed} data-testid="hide-passed">
        {messages.hidePassed}
      </Switch>
      <div className="overflow-x-auto">
        <table className="text-xs border-separate border-spacing-1" data-testid="failure-grid">
          <thead>
            <tr>
              <th />
              {cases.map((c) => (
                <th key={c.caseId} className="font-normal text-default-500 whitespace-nowrap" title={c.title}>
                  {itemRef('TC', c.number)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {grid.runIds.map((runId, i) => (
              <tr key={runId}>
                <th className="font-normal text-start pe-2 whitespace-nowrap max-w-48 truncate">
                  {runNames.get(runId)}
                </th>
                {cases.map((c) => {
                  const status = c.cells[i];
                  return (
                    <td
                      key={c.caseId}
                      title={`${c.title} · ${runNames.get(runId)}: ${label(status)}`}
                      aria-label={label(status)}
                      className={`h-7 w-7 min-w-7 rounded-md border border-divider ${status === null ? 'border-dashed' : ''}`}
                      style={status === null ? undefined : { backgroundColor: `${runCaseStatusColors[status]}33` }}
                    >
                      {status !== null && (
                        <span className="flex justify-center">
                          <RunCaseStatus uid={testRunCaseStatus[status].uid} />
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
