'use client';
import { useCallback, useContext, useEffect, useState } from 'react';
import { Card, CardBody, Tab, Tabs } from '@heroui/react';
import dayjs from 'dayjs';
import { fetchPlan, formatPlanId } from '../plansControl';
import PlanCasesTab, { CaseTableMessageProps } from './PlanCasesTab';
import History from '@/components/History';
import { TokenContext } from '@/utils/TokenProvider';
import { logError } from '@/utils/errorHandler';
import { LocaleCodeType } from '@/types/locale';
import { PlanDetailType, PlansMessages } from '@/types/plan';
import { HistoryMessages } from '@/types/audit';

type Props = CaseTableMessageProps & {
  projectId: string;
  planId: string;
  locale: LocaleCodeType;
  messages: PlansMessages;
  historyMessages: HistoryMessages;
};

export default function PlanPage({ projectId, planId, locale, messages, historyMessages, ...caseTable }: Props) {
  const context = useContext(TokenContext);
  const [plan, setPlan] = useState<PlanDetailType | null>(null);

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
      <div className="flex items-baseline gap-3 pb-2">
        <span className="text-default-500">{formatPlanId(plan.id)}</span>
        <h3 className="font-bold text-lg" data-testid="plan-title">
          {plan.title}
        </h3>
      </div>
      <Tabs aria-label="plan tabs" variant="underlined" destroyInactiveTabPanel>
        <Tab key="overview" title={messages.overview}>
          <Card className="max-w-2xl" shadow="sm">
            <CardBody className="gap-2 text-sm">
              <div className="font-semibold">{messages.details}</div>
              {plan.description && <p className="whitespace-pre-wrap">{plan.description}</p>}
              <div className="text-default-500">
                {messages.created}: {dayjs(plan.createdAt).format('YYYY/MM/DD HH:mm')} · {messages.updated}:{' '}
                {dayjs(plan.updatedAt).format('YYYY/MM/DD HH:mm')}
              </div>
            </CardBody>
          </Card>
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
    </div>
  );
}
