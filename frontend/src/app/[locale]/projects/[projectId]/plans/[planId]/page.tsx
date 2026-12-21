import { getTranslations } from 'next-intl/server';
import PlanPage from './PlanPage';
import { LocaleCodeType } from '@/types/locale';
import { BRAND } from '@/config/brand';
import { getPlansMessages } from '@/utils/plansMessages';
import { getCaseTableMessages } from '@/utils/caseTableMessages';
import { getHistoryMessages } from '@/utils/historyMessages';

export async function generateMetadata({ params }: { params: Promise<{ locale: LocaleCodeType }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'Plans' });
  return {
    title: `${t('plan_list')} | ${BRAND.name}`,
    robots: { index: false, follow: false },
  };
}

export default async function Page({
  params,
}: {
  params: Promise<{ projectId: string; planId: string; locale: string }>;
}) {
  const { projectId, planId, locale } = await params;
  const caseTable = await getCaseTableMessages();
  return (
    <PlanPage
      projectId={projectId}
      planId={planId}
      locale={locale as LocaleCodeType}
      messages={await getPlansMessages()}
      caseMessages={caseTable.messages}
      priorityMessages={caseTable.priorityMessages}
      testTypeMessages={caseTable.testTypeMessages}
      runCaseStatusMessages={caseTable.runCaseStatusMessages}
      historyMessages={await getHistoryMessages()}
    />
  );
}
