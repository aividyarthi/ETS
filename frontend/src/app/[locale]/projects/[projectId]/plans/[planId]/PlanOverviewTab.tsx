'use client';
import { useContext, useEffect, useMemo, useState } from 'react';
import { Card, CardBody, Switch, Table, TableBody, TableCell, TableColumn, TableHeader, TableRow } from '@heroui/react';
import dayjs from 'dayjs';
import { fetchPlanOverview } from '../plansControl';
import { runCaseStatusColors } from '../../runs/[runId]/RunCaseStatus';
import CoverageDonut from './CoverageDonut';
import FailureGrid from './FailureGrid';
import { RESULT_ORDER, testRunCaseStatus, testRunStatus } from '@/config/selection';
import { Link, NextUiLinkClasses } from '@/src/i18n/routing';
import { TokenContext } from '@/utils/TokenProvider';
import { logError } from '@/utils/errorHandler';
import { LocaleCodeType } from '@/types/locale';
import { PlanOverviewType, PlansMessages } from '@/types/plan';
import { RunStatusMessages, TestRunCaseStatusMessages } from '@/types/status';

type Props = {
  projectId: string;
  planId: string;
  locale: LocaleCodeType;
  messages: PlansMessages;
  runStatusMessages: RunStatusMessages;
  runCaseStatusMessages: TestRunCaseStatusMessages;
};

// a run is open unless it is done (4) or closed (5)
const isOpen = (state: number | null) => state === null || state < 4;
const date = (value: string) => dayjs(value).format('YYYY/MM/DD HH:mm');

export default function PlanOverviewTab({
  projectId,
  planId,
  locale,
  messages,
  runStatusMessages,
  runCaseStatusMessages,
}: Props) {
  const context = useContext(TokenContext);
  const [overview, setOverview] = useState<PlanOverviewType | null>(null);
  const [onlyOpen, setOnlyOpen] = useState(false);

  useEffect(() => {
    if (!context.isSignedIn()) return;
    fetchPlanOverview(context.token.access_token, planId)
      .then(setOverview)
      .catch((error: unknown) => logError('Error fetching plan overview', error));
  }, [context, planId]);

  const runNames = useMemo(() => new Map(overview?.runs.map((r) => [r.id, r.name])), [overview]);
  if (!overview) return null;

  const { plan, caseCount, projectCaseCount, runs, failureGrid } = overview;
  const openRuns = runs.filter((r) => isOpen(r.state));
  const percent = projectCaseCount ? Math.round((caseCount / projectCaseCount) * 100) : 0;
  const runLink = (run: { id: number; name: string }) => (
    <Link href={`/projects/${projectId}/runs/${run.id}`} locale={locale} className={NextUiLinkClasses}>
      {run.name}
    </Link>
  );

  return (
    <div className="flex flex-col gap-4 pb-6" data-testid="plan-overview">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card shadow="sm">
          <CardBody className="gap-2 text-sm">
            <div className="font-semibold">{messages.details}</div>
            {plan.description && <p className="whitespace-pre-wrap">{plan.description}</p>}
            <div>
              {messages.createdBy}: {plan.createdByName ?? '-'}
            </div>
            <div>
              {messages.created}: {date(plan.createdAt)}
            </div>
            <div>
              {messages.cases}: {caseCount}
            </div>
          </CardBody>
        </Card>
        <Card shadow="sm">
          <CardBody className="gap-2 text-sm">
            <div className="font-semibold">{messages.openRuns}</div>
            {openRuns.length === 0 && <div className="text-default-500">{messages.noRuns}</div>}
            {openRuns.map((run) => (
              <div key={run.id}>{runLink(run)}</div>
            ))}
          </CardBody>
        </Card>
        <Card shadow="sm">
          <CardBody className="gap-2 text-sm">
            <div className="font-semibold">{messages.coverage}</div>
            <div className="h-40">
              <CoverageDonut
                covered={caseCount}
                total={projectCaseCount}
                coveredLabel={messages.covered}
                notCoveredLabel={messages.notCovered}
              />
            </div>
            <div data-testid="coverage-sentence">
              {messages.coverageSentence
                .replace('{covered}', String(caseCount))
                .replace('{total}', String(projectCaseCount))
                .replace('{percent}', String(percent))}
            </div>
          </CardBody>
        </Card>
      </div>

      {failureGrid.runIds.length > 0 && (
        <Card shadow="sm">
          <CardBody className="gap-2 text-sm">
            <div className="font-semibold">{messages.failureGrid}</div>
            <FailureGrid
              grid={failureGrid}
              runNames={runNames}
              messages={messages}
              runCaseStatusMessages={runCaseStatusMessages}
            />
          </CardBody>
        </Card>
      )}

      <Card shadow="sm">
        <CardBody className="gap-2 text-sm">
          <div className="flex items-center justify-between">
            <div className="font-semibold">{messages.runs}</div>
            <Switch size="sm" isSelected={onlyOpen} onValueChange={setOnlyOpen} data-testid="only-open-runs">
              {messages.onlyOpenRuns}
            </Switch>
          </div>
          <Table isCompact aria-label="Plan runs table" removeWrapper>
            <TableHeader>
              <TableColumn key="name">{messages.name}</TableColumn>
              <TableColumn key="state">{messages.state}</TableColumn>
              <TableColumn key="progress">{messages.progress}</TableColumn>
              <TableColumn key="created">{messages.created}</TableColumn>
              <TableColumn key="updated">{messages.updated}</TableColumn>
            </TableHeader>
            <TableBody emptyContent={messages.noRuns} items={onlyOpen ? openRuns : runs}>
              {(run) => (
                <TableRow key={run.id}>
                  <TableCell>{runLink(run)}</TableCell>
                  <TableCell>{run.state === null ? '-' : runStatusMessages[testRunStatus[run.state].uid]}</TableCell>
                  <TableCell>
                    <div className="flex h-2 w-32 rounded-full overflow-hidden bg-default-100">
                      {RESULT_ORDER.map((status) => (
                        <div
                          key={status}
                          title={`${runCaseStatusMessages[testRunCaseStatus[status].uid]}: ${run.counts[status] ?? 0}`}
                          style={{
                            width: `${run.total ? ((run.counts[status] ?? 0) / run.total) * 100 : 0}%`,
                            backgroundColor: runCaseStatusColors[status],
                          }}
                        />
                      ))}
                    </div>
                  </TableCell>
                  <TableCell>{date(run.createdAt)}</TableCell>
                  <TableCell>{date(run.updatedAt)}</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardBody>
      </Card>
    </div>
  );
}
