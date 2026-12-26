'use client';
import { Fragment, useContext, useEffect, useMemo, useState } from 'react';
import { Switch, Table, TableBody, TableCell, TableColumn, TableHeader, TableRow } from '@heroui/react';
import dayjs from 'dayjs';
import { fetchPlanOverview } from '../plansControl';
import CoverageDonut from './CoverageDonut';
import FailureGrid from './FailureGrid';
import ProgressBar from '@/components/ProgressBar';
import RunStateChip from '@/components/RunStateChip';
import SectionCard from '@/components/SectionCard';
import { tableLook } from '@/components/tableLook';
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
  // rounded down, so 100% always means every case
  const percent = projectCaseCount ? Math.floor((caseCount * 100) / projectCaseCount) : 0;
  const runLink = (run: { id: number; name: string }) => (
    <Link href={`/projects/${projectId}/runs/${run.id}`} locale={locale} className={NextUiLinkClasses}>
      {run.name}
    </Link>
  );

  return (
    <div className="flex flex-col gap-4" data-testid="plan-overview">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <SectionCard title={messages.details} className="text-sm">
          {plan.description && <p className="whitespace-pre-wrap wrap-anywhere">{plan.description}</p>}
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
            {[
              [messages.createdBy, plan.createdByName ?? '-'],
              [messages.created, date(plan.createdAt)],
              [messages.cases, caseCount],
            ].map(([name, value]) => (
              <Fragment key={name}>
                <dt className="text-default-500">{name}</dt>
                <dd className="min-w-0 wrap-anywhere">{value}</dd>
              </Fragment>
            ))}
          </dl>
        </SectionCard>
        <SectionCard title={messages.openRuns} className="text-sm">
          {openRuns.length === 0 && <div className="text-default-500">{messages.noRuns}</div>}
          {openRuns.map((run) => (
            <div
              key={run.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-divider bg-content2 px-3 py-2"
            >
              <div className="min-w-0 wrap-anywhere">{runLink(run)}</div>
              {run.state !== null && <RunStateChip state={run.state} messages={runStatusMessages} />}
            </div>
          ))}
        </SectionCard>
        <SectionCard title={messages.coverage} className="text-sm">
          <div className="h-52">
            <CoverageDonut
              covered={caseCount}
              percent={percent}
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
        </SectionCard>
      </div>

      {failureGrid.runIds.length > 0 && (
        <SectionCard title={messages.failureGrid} className="text-sm">
          <FailureGrid
            grid={failureGrid}
            runNames={runNames}
            messages={messages}
            runCaseStatusMessages={runCaseStatusMessages}
          />
        </SectionCard>
      )}

      <SectionCard
        title={messages.runs}
        className="text-sm"
        actions={
          <Switch size="sm" isSelected={onlyOpen} onValueChange={setOnlyOpen} data-testid="only-open-runs">
            {messages.onlyOpenRuns}
          </Switch>
        }
      >
        <Table isCompact aria-label="Plan runs table" classNames={tableLook}>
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
                <TableCell>
                  {run.state === null ? '-' : <RunStateChip state={run.state} messages={runStatusMessages} />}
                </TableCell>
                <TableCell>
                  <ProgressBar counts={run.counts} total={run.total} labels={runCaseStatusMessages} />
                </TableCell>
                <TableCell>{date(run.createdAt)}</TableCell>
                <TableCell>{date(run.updatedAt)}</TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </SectionCard>
    </div>
  );
}
