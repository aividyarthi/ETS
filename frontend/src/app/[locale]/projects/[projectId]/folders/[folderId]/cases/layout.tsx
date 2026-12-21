import { getTranslations } from 'next-intl/server';
import CasesLayoutClient from './CasesLayoutClient';
import { PriorityMessages } from '@/types/priority';
import { TestTypeMessages } from '@/types/testType';
import { TestRunCaseStatusMessages } from '@/types/status';
import { LocaleCodeType } from '@/types/locale';
import { CreateRunMessages } from '@/types/run';

export default async function CasesLayout({
  children,
  params,
}: {
  children: React.ReactNode;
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
    owner: t('owner'),
    lastResult: t('last_result'),
    lastRun: t('last_run'),
    notRun: t('not_run'),
    columns: t('columns'),
    groupByFolder: t('group_by_folder'),
    folder: t('folder'),
    quickCreate: t('quick_create'),
    duplicate: t('duplicate'),
    copyTo: t('copy_to'),
    moveTo: t('move_to'),
    chooseFolder: t('choose_folder'),
    untitledCase: t('untitled_case'),
    edit: t('edit'),
    bulkEdit: t('bulk_edit'),
    automationStatus: t('automation_status'),
    automated: t('automated'),
    automationNotRequired: t('automation_not_required'),
    cannotBeAutomated: t('cannot_be_automated'),
    obsolete: t('obsolete'),
    template: t('template'),
    text: t('text'),
    step: t('step'),
    noOwner: t('no_owner'),
    addTags: t('add_tags'),
    removeTags: t('remove_tags'),
    multipleValues: t('multiple_values'),
    preview: t('preview'),
    confirm: t('confirm'),
    back: t('back'),
    noChanges: t('no_changes'),
    casesUpdated: t('cases_updated'),
    changes: t('changes'),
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

  const rcst = await getTranslations('RunCaseStatus');
  const runCaseStatusMessages: TestRunCaseStatusMessages = {
    untested: rcst('untested'),
    passed: rcst('passed'),
    failed: rcst('failed'),
    retest: rcst('retest'),
    skipped: rcst('skipped'),
  };

  const rt = await getTranslations('Runs');
  const createRunMessages: CreateRunMessages = {
    createTestRun: rt('create_test_run'),
    allCasesInProject: rt('all_cases_in_project'),
    thisFolderOnly: rt('this_folder_only'),
    thisFolderAndSubfolders: rt('this_folder_and_subfolders'),
    selectedCases: rt('selected_cases'),
    shownCases: rt('shown_cases'),
    casesCount: rt('cases_count'),
    runName: rt('run_name'),
    runDescription: rt('run_description'),
    assignTo: rt('assign_to'),
    caseOwners: rt('case_owners'),
    onePerson: rt('one_person'),
    nobody: rt('nobody'),
    pickPerson: rt('pick_person'),
    searchMembers: rt('search_members'),
    noCasesToAdd: rt('no_cases_to_add'),
    pleaseEnter: rt('please_enter'),
    close: rt('close'),
    create: rt('create'),
  };

  return (
    <CasesLayoutClient
      projectId={projectId}
      folderId={folderId}
      locale={locale as LocaleCodeType}
      messages={messages}
      priorityMessages={priorityMessages}
      testTypeMessages={testTypeMessages}
      runCaseStatusMessages={runCaseStatusMessages}
      createRunMessages={createRunMessages}
    >
      {children}
    </CasesLayoutClient>
  );
}
