'use client';
import { useCallback, useContext, useEffect, useState } from 'react';
import { Button, Tab, Tabs } from '@heroui/react';
import { Play } from 'lucide-react';
import { fetchPlan, formatPlanId } from '../plansControl';
import CreateRunPanel from '../../runs/CreateRunPanel';
import PlanCasesTab, { CaseTableMessageProps } from './PlanCasesTab';
import PlanOverviewTab from './PlanOverviewTab';
import History from '@/components/History';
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
  const [plan, setPlan] = useState<PlanDetailType | null>(null);
  const [runPanelOpen, setRunPanelOpen] = useState(false);

  const load = useCallback(async () => {
    if (!context.isSignedIn()) return;
    try {
      setPlan(await fetchPlan(context.token.access_token, planId));
    } catch (error: unknown) {
      logError('Error fetching plan', error);
    }
  }, [context, planId]);
  useEffect(() => {
    load();
  }, [load]);

  if (!plan) return null;

  return (
    <div className="px-6 pt-4 grow min-w-0">
      <div className="flex items-center justify-between gap-3 pb-2">
        <div className="flex items-baseline gap-3">
          <span className="text-default-500">{formatPlanId(plan.id)}</span>
          <h3 className="font-bold text-lg" data-testid="plan-title">
            {plan.title}
          </h3>
        </div>
        <Button
          size="sm"
          color="primary"
          startContent={<Play size={16} />}
          isDisabled={!context.isProjectReporter(Number(projectId))}
          onPress={() => setRunPanelOpen(true)}
        >
          {createRunMessages.createTestRun}
        </Button>
      </div>
      <Tabs aria-label="plan tabs" variant="underlined" destroyInactiveTabPanel>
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
        caseCount={null}
        scopeLabel={`${formatPlanId(plan.id)} · ${plan.title}`}
        open={runPanelOpen}
        onClose={() => setRunPanelOpen(false)}
        messages={createRunMessages}
        locale={locale}
      />
    </div>
  );
}
