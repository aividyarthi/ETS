import { getTranslations } from 'next-intl/server';
import { ProjectHome } from './ProjectHome';
import { LocaleCodeType } from '@/types/locale';
import { PriorityMessages } from '@/types/priority';
import { TestTypeMessages } from '@/types/testType';
import { TestRunCaseStatusMessages } from '@/types/status';
import { BRAND } from '@/config/brand';

export type HomeMessages = {
  folders: string;
  testCases: string;
  testRuns: string;
  passRate: string;
  ofCases: string;
  progress: string;
  testClassification: string;
  byType: string;
  byPriority: string;
  newRun: string;
  exportRuns: string;
  members: string;
  settings: string;
  nothingYet: string;
  public: string;
  private: string;
};

export async function generateMetadata({ params }: { params: Promise<{ locale: LocaleCodeType }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'Home' });
  return {
    title: `${t('home')} | ${BRAND.name}`,
    robots: { index: false, follow: false },
  };
}

export default async function Page({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const t = await getTranslations('Home');
  const pr = await getTranslations('Projects');
  const messages: HomeMessages = {
    folders: t('Folders'),
    testCases: t('test_cases'),
    testRuns: t('test_runs'),
    passRate: t('pass_rate'),
    ofCases: t.raw('of_cases'),
    progress: t('progress'),
    testClassification: t('test_classification'),
    byType: t('by_type'),
    byPriority: t('by_priority'),
    newRun: t('new_run'),
    exportRuns: t('export_runs'),
    members: t('members'),
    settings: t('settings'),
    nothingYet: t('nothing_yet'),
    public: pr('public'),
    private: pr('private'),
  };

  const rcst = await getTranslations('RunCaseStatus');
  const testRunCaseStatusMessages: TestRunCaseStatusMessages = {
    untested: rcst('untested'),
    passed: rcst('passed'),
    failed: rcst('failed'),
    retest: rcst('retest'),
    skipped: rcst('skipped'),
    blocked: rcst('blocked'),
  };

  const tt = await getTranslations('Type');
  const testTypeMessages: TestTypeMessages = {
    other: tt('other'),
    security: tt('security'),
    performance: tt('performance'),
    accessibility: tt('accessibility'),
    functional: tt('functional'),
    acceptance: tt('acceptance'),
    usability: tt('usability'),
    smokeSanity: tt('smoke_sanity'),
    compatibility: tt('compatibility'),
    destructive: tt('destructive'),
    regression: tt('regression'),
    automated: tt('automated'),
    manual: tt('manual'),
    negative: tt('negative'),
    boundary: tt('boundary'),
    endToEnd: tt('end_to_end'),
  };

  const pt = await getTranslations('Priority');
  const priorityMessages: PriorityMessages = {
    critical: pt('critical'),
    high: pt('high'),
    medium: pt('medium'),
    low: pt('low'),
  };

  return (
    <>
      <ProjectHome
        projectId={projectId}
        messages={messages}
        testRunCaseStatusMessages={testRunCaseStatusMessages}
        testTypeMessages={testTypeMessages}
        priorityMessages={priorityMessages}
      />
    </>
  );
}
