'use client';
import { useCallback, useContext, useEffect, useState } from 'react';
import { Button, Tab, Tabs } from '@heroui/react';
import { Play } from 'lucide-react';
import { useCrumbs, useItemRef } from '../../ProjectKeyProvider';
import { fetchPlan, fetchPlanOverview } from '../plansControl';
import CreateRunPanel from '../../runs/CreateRunPanel';
import PlanCasesTab, { CaseTableMessageProps } from './PlanCasesTab';
import PlanOverviewTab from './PlanOverviewTab';
import { Link, NextUiLinkClasses } from '@/src/i18n/routing';
import History from '@/components/History';
import PageHeader from '@/components/PageHeader';
import { BRAND } from '@/config/brand';
import { TokenContext } from '@/utils/TokenProvider';
import { logError } from '@/utils/errorHandler';
import { LocaleCodeType } from '@/types/locale';
import { PlanDetailType, PlansMessages } from '@/types/plan';
import { HistoryMessages } from '@/types/audit';
import { CreateRunMessages } from '@/types/run';
import { RunStatusMessages } from '@/types/status';

type Props = CaseTableMessageProps & {
  projectId: string;
  planId: string;
  locale: LocaleCodeType;
  messages: PlansMessages;
  historyMessages: HistoryMessages;
  createRunMessages: CreateRunMessages;
  runStatusMessages: RunStatusMessages;
};

export default function PlanPage({
  projectId,
  planId,
  locale,
  messages,
  historyMessages,
  createRunMessages,
  runStatusMessages,
  ...caseTable
}: Props) {
  const context = useContext(TokenContext);
  const itemRef = useItemRef();
  const [plan, setPlan] = useState<PlanDetailType | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [runPanelOpen, setRunPanelOpen] = useState(false);
  const crumbs = useCrumbs(
    { label: messages.planList, href: `/projects/${projectId}/plans` },
    { label: plan ? itemRef('TP', plan.number) : '' }
  );
  const [caseCount, setCaseCount] = useState<number | null>(null);

  const load = useCallback(async () => {
    if (!context.isSignedIn()) return;
    try {
      setPlan(await fetchPlan(context.token.access_token, planId));
      setNotFound(false);
    } catch (error: unknown) {
      if (error instanceof Error && error.cause === 404) setNotFound(true);
      logError('Error fetching plan', error);
    }
  }, [context, planId]);
  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    if (plan) document.title = `${itemRef('TP', plan.number)} ${plan.title} | ${BRAND.name}`.trim();
  }, [plan, itemRef]);

  const openRunPanel = async () => {
    setRunPanelOpen(true);
    // counted on every opening: the plan's queries and cases may have changed since the last one
    setCaseCount(null);
    try {
      setCaseCount((await fetchPlanOverview(context.token.access_token, planId)).caseCount);
    } catch (error: unknown) {
      logError('Error fetching plan case count', error);
    }
  };

  if (notFound) {
    return (
      <div className="px-6 pt-4">
        <p>{messages.planNotFound}</p>
        <Link href={`/projects/${projectId}/plans`} locale={locale} className={NextUiLinkClasses}>
          {messages.backToPlans}
        </Link>
      </div>
    );
  }
  if (!plan) return null;

  return (
    <div className="min-w-0 grow px-6 pt-6 pb-10">
      <PageHeader
        title={
          <>
            <span className="text-default-500">{itemRef('TP', plan.number)}</span>{' '}
            <span data-testid="plan-title">{plan.title}</span>
          </>
        }
        crumbs={crumbs}
        actions={
          <Button
            size="sm"
            color="primary"
            startContent={<Play size={16} />}
            isDisabled={!context.isProjectReporter(Number(projectId))}
            onPress={openRunPanel}
          >
            {createRunMessages.createTestRun}
          </Button>
        }
      />
      <Tabs
        aria-label="plan tabs"
        variant="underlined"
        classNames={{ base: '-mt-3 w-full border-b border-divider', cursor: 'bg-primary' }}
        destroyInactiveTabPanel
      >
        <Tab key="overview" title={messages.overview}>
          <PlanOverviewTab
            projectId={projectId}
            planId={planId}
            locale={locale}
            messages={messages}
            runStatusMessages={runStatusMessages}
            runCaseStatusMessages={caseTable.runCaseStatusMessages}
          />
        </Tab>
        <Tab key="cases" title={messages.testCases}>
          <PlanCasesTab
            projectId={projectId}
            plan={plan}
            onQueriesChange={load}
            locale={locale}
            messages={messages}
            {...caseTable}
          />
        </Tab>
        <Tab key="history" title={historyMessages.title}>
          <History entityType="plan" entityId={plan.id} messages={historyMessages} />
        </Tab>
      </Tabs>
      <CreateRunPanel
        projectId={projectId}
        selection={{ kind: 'plan', planId: plan.id }}
        caseCount={caseCount}
        scopeLabel={`${itemRef('TP', plan.number)} · ${plan.title}`}
        open={runPanelOpen}
        onClose={() => setRunPanelOpen(false)}
        messages={createRunMessages}
        locale={locale}
      />
    </div>
  );
}
