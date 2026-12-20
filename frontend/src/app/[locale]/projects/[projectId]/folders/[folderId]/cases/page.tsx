import { getTranslations } from 'next-intl/server';
import CasesPane from './CasesPane';
import { PriorityMessages } from '@/types/priority';
import { TestTypeMessages } from '@/types/testType';
import { LocaleCodeType } from '@/types/locale';
import { BRAND } from '@/config/brand';

export async function generateMetadata({ params }: { params: Promise<{ locale: LocaleCodeType }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'Cases' });
  return {
    title: `${t('test_case_list')} | ${BRAND.name}`,
    robots: { index: false, follow: false },
  };
}

export default async function Page({
  params,
}: {
  params: Promise<{ projectId: string; folderId: string; locale: string }>;
}) {
  const { projectId, folderId, locale } = await params;
  const t = await getTranslations('Cases');
  const messages = {
    testCaseList: t('test_case_list'),
    id: t('id'),
    title: t('title'),
    priority: t('priority'),
    actions: t('actions'),
    deleteCase: t('delete_case'),
    delete: t('delete'),
    close: t('close'),
    areYouSure: t('are_you_sure'),
    newTestCase: t('new_test_case'),
    export: t('export'),
    status: t('status'),
    noCasesFound: t('no_cases_found'),
    caseTitle: t('case_title'),
    caseDescription: t('case_description'),
    caseTitleOrDescription: t('case_title_or_description'),
    create: t('create'),
    pleaseEnter: t('please_enter'),
    apply: t('apply'),
    filter: t('filter'),
    clearAll: t('clear_all'),
    selectPriorities: t('select_priorities'),
    selected: t('selected'),
    type: t('type'),
    selectTypes: t('select_types'),
    casesSelected: t('cases_selected'),
    selectAction: t('select_action'),
    move: t('move'),
    clone: t('clone'),
    casesMoved: t('cases_moved'),
    casesCloned: t('cases_cloned'),
    tags: t('tags'),
    selectTags: t('select_tags'),
    import: t('import'),
    importCases: t('import_cases'),
    importAvailable: t('import_available'),
    downloadTemplate: t('download_template'),
    clickToUpload: t('click_to_upload'),
    orDragAndDrop: t('or_drag_and_drop'),
    maxFileSize: t('max_file_size'),
    casesImported: t('cases_imported'),
    createMore: t('create_more'),
  };

  const priorityTranslation = await getTranslations('Priority');
  const priorityMessages: PriorityMessages = {
    critical: priorityTranslation('critical'),
    high: priorityTranslation('high'),
    medium: priorityTranslation('medium'),
    low: priorityTranslation('low'),
  };

  const testTypeTranslation = await getTranslations('Type');
  const testTypeMessages: TestTypeMessages = {
    other: testTypeTranslation('other'),
    security: testTypeTranslation('security'),
    performance: testTypeTranslation('performance'),
    accessibility: testTypeTranslation('accessibility'),
    functional: testTypeTranslation('functional'),
    acceptance: testTypeTranslation('acceptance'),
    usability: testTypeTranslation('usability'),
    smokeSanity: testTypeTranslation('smoke_sanity'),
    compatibility: testTypeTranslation('compatibility'),
    destructive: testTypeTranslation('destructive'),
    regression: testTypeTranslation('regression'),
    automated: testTypeTranslation('automated'),
    manual: testTypeTranslation('manual'),
  };

  return (
    <>
      <CasesPane
        projectId={projectId}
        folderId={folderId}
        locale={locale as LocaleCodeType}
        messages={messages}
        priorityMessages={priorityMessages}
        testTypeMessages={testTypeMessages}
      />
    </>
  );
}
