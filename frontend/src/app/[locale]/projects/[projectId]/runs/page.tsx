import { getTranslations } from 'next-intl/server';
import RunsPage from './RunsPage';
import { LocaleCodeType } from '@/types/locale';
import { BRAND } from '@/config/brand';

export async function generateMetadata({ params }: { params: Promise<{ locale: LocaleCodeType }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'Runs' });
  return {
    title: `${t('run_list')} | ${BRAND.name}`,
    robots: { index: false, follow: false },
  };
}

export default async function Page({ params }: { params: Promise<{ projectId: string; locale: string }> }) {
  const { projectId, locale } = await params;
  const t = await getTranslations('Runs');
  const messages = {
    runList: t('run_list'),
    progress: t('progress'),
    passedOf: t.raw('passed_of'),
    startedBy: t('started_by'),
    all: t('all'),
    status: t('status'),
    searchRuns: t('search_runs'),
    sortBy: t('sort_by'),
    sortNewest: t('sort_newest'),
    sortOldest: t('sort_oldest'),
    sortName: t('sort_name'),
    run: t('run'),
    editRun: t('edit_run'),
    newRun: t('new_run'),
    deleteRun: t('delete_run'),
    id: t('id'),
    name: t('name'),
    description: t('description'),
    lastUpdate: t('last_update'),
    actions: t('actions'),
    runName: t('run_name'),
    runDescription: t('run_description'),
    noRunsFound: t('no_runs_found'),
    close: t('close'),
    create: t('create'),
    update: t('update'),
    pleaseEnter: t('please_enter'),
    tooLong: (await getTranslations('ProjectDialog'))('too_long'),
    areYouSure: t('are_you_sure'),
    delete: t('delete'),
    exportList: t('export_list'),
    exportRunList: t('export_run_list'),
    fromUtc: t('from_utc'),
    toUtc: t('to_utc'),
    exportListHint: t('export_list_hint'),
    exportListFailed: t('export_list_failed'),
    download: t('download'),
  };

  const rst = await getTranslations('RunStatus');
  const runStatusMessages = {
    new: rst('new'),
    inProgress: rst('inProgress'),
    underReview: rst('underReview'),
    rejected: rst('rejected'),
    done: rst('done'),
    closed: rst('closed'),
  };

  const rcst = await getTranslations('RunCaseStatus');
  const testRunCaseStatusMessages = {
    untested: rcst('untested'),
    passed: rcst('passed'),
    failed: rcst('failed'),
    retest: rcst('retest'),
    skipped: rcst('skipped'),
    blocked: rcst('blocked'),
  };

  return (
    <RunsPage
      projectId={projectId}
      locale={locale as LocaleCodeType}
      messages={messages}
      runStatusMessages={runStatusMessages}
      testRunCaseStatusMessages={testRunCaseStatusMessages}
    />
  );
}
