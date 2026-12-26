import { getTranslations } from 'next-intl/server';
import CaseEditor from './CaseEditor';
import { getHistoryMessages } from '@/utils/historyMessages';
import { PriorityMessages } from '@/types/priority';
import { TestTypeMessages } from '@/types/testType';

export default async function Page({
  params,
}: {
  params: Promise<{
    projectId: string;
    caseId: string;
    locale: string;
  }>;
}) {
  const { projectId, caseId, locale } = await params;
  const t = await getTranslations('Case');
  const tc = await getTranslations('Cases');
  const messages = {
    backToCases: t('back_to_cases'),
    caseDeleted: t('case_deleted'),
    createAndNext: t('create_and_next'),
    caseConflict: t('case_conflict'),
    reload: t('reload'),
    updating: t('updating'),
    update: t('update'),
    updatedTestCase: t('updated_test_case'),
    basic: t('basic'),
    title: t('title'),
    key: t('key'),
    tooLong: (await getTranslations('ProjectDialog'))('too_long'),
    description: t('description'),
    testCaseDescription: t('test_case_description'),
    priority: t('priority'),
    type: t('type'),
    automationStatus: tc('automation_status'),
    automated: tc('automated'),
    automationNotRequired: tc('automation_not_required'),
    cannotBeAutomated: tc('cannot_be_automated'),
    obsolete: tc('obsolete'),
    template: t('template'),
    testDetail: t('test_detail'),
    preconditions: t('preconditions'),
    expectedResult: t('expected_result'),
    step: t('step'),
    text: t('text'),
    steps: t('steps'),
    newStep: t('new_step'),
    detailsOfTheStep: t('details_of_the_step'),
    deleteThisStep: t('delete_this_step'),
    insertStep: t('insert_step'),
    hintNoExpected: t('hint_no_expected'),
    hintSeveralActions: t('hint_several_actions'),
    hintVague: t.raw('hint_vague'),
    hintCondition: t('hint_condition'),
    hintCheckInStep: t('hint_check_in_step'),
    attachments: t('attachments'),
    delete: t('delete'),
    download: t('download'),
    close: t('close'),
    deleteFile: t('delete_file'),
    clickToUpload: t('click_to_upload'),
    orDragAndDrop: t('or_drag_and_drop'),
    maxFileSize: t('max_file_size'),
    areYouSureLeave: t('are_you_sure_leave'),
    tags: t('tags'),
    createTag: t('create_tag'),
    maxTagsLimit: t('max_tags_limit'),
    tagAlreadyExists: t('tag_already_exists'),
    tagCreatedAndAdded: t('tag_created_and_added'),
    errorCreatingTag: t('error_creating_tag'),
    errorUpdatingTestCase: t('error_updating_test_case'),
    searchOrCreateTag: t('search_or_create_tag'),
    noTagsSelected: t('no_tags_selected'),
    owner: t('owner'),
    noOwner: t('no_owner'),
    details: t('details'),
    previous: t('previous'),
    next: t('next'),
    position: t.raw('position'),
    expand: t('expand'),
    collapse: t('collapse'),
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

  const priorityTranslation = await getTranslations('Priority');
  const priorityMessages: PriorityMessages = {
    critical: priorityTranslation('critical'),
    high: priorityTranslation('high'),
    medium: priorityTranslation('medium'),
    low: priorityTranslation('low'),
  };

  return (
    <CaseEditor
      projectId={projectId}
      caseId={caseId}
      messages={messages}
      testTypeMessages={testTypeMessages}
      priorityMessages={priorityMessages}
      historyMessages={await getHistoryMessages()}
      locale={locale}
    />
  );
}
