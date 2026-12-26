import { getTranslations } from 'next-intl/server';
import RunEditor from './RunEditor';
import { getHistoryMessages } from '@/utils/historyMessages';
import { RunMessages } from '@/types/run';
import { PriorityMessages } from '@/types/priority';
import { RunStatusMessages, TestRunCaseStatusMessages } from '@/types/status';
import { TestTypeMessages } from '@/types/testType';
import type { AttachmentMessages } from '@/types/attachment';

export default async function RunLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ projectId: string; runId: string; locale: string }>;
}) {
  const { projectId, runId, locale } = await params;
  const t = await getTranslations('Run');
  const caseT = await getTranslations('Case');
  const messages: RunMessages = {
    backToRuns: t('back_to_runs'),
    caseDeleted: caseT('case_deleted'),
    deletedFolders: t('deleted_folders'),
    updating: t('updating'),
    update: t('update'),
    updatedTestRun: t('updated_test_run'),
    export: t('export'),
    progress: t('progress'),
    refresh: t('refresh'),
    id: t('id'),
    title: t('title'),
    pleaseEnter: t('please_enter'),
    tooLong: (await getTranslations('ProjectDialog'))('too_long'),
    description: t('description'),
    priority: t('priority'),
    actions: t('actions'),
    status: t('status'),
    selectTestCase: t('select_test_case'),
    testCaseSelection: t('test_case_selection'),
    includeInRun: t('include_in_run'),
    excludeFromRun: t('exclude_from_run'),
    noCasesFound: t('no_cases_found'),
    areYouSureLeave: t('are_you_sure_leave'),
    type: t('type'),
    testDetail: t('test_detail'),
    steps: t('steps'),
    key: t('key'),
    preconditions: t('preconditions'),
    expectedResult: t('expected_result'),
    detailsOfTheStep: t('details_of_the_step'),
    close: t('close'),
    filter: t('filter'),
    clearAll: t('clear_all'),
    apply: t('apply'),
    selectStatus: t('select_status'),
    pleaseSave: t('please_save'),
    caseTitleOrDescription: t('case_title_or_description'),
    selected: t('selected'),
    tags: t('tags'),
    selectTags: t('select_tags'),
    comments: t('comments'),
    assignee: t('assignee'),
    unassigned: t('unassigned'),
    assignTo: t('assign_to'),
    assignedToMe: t('assigned_to_me'),
    assignSelected: t('assign_selected'),
    filterByAssignee: t('filter_by_assignee'),
    selectAssignee: t('select_assignee'),
    searchAssignee: t('search_assignee'),
    fromPlan: t('from_plan'),
    testedBy: t('tested_by'),
    addCases: t('add_cases'),
    backToRun: t('back_to_run'),
    setResult: t('set_result'),
    resetResults: t('reset_results'),
    remove: t('remove'),
    removeCases: t('remove_cases'),
    // {count} is filled in on the page
    removeCasesConfirm: t.raw('remove_cases_confirm') as string,
    // {result}, {step}, {stepResult} are filled in on the page
    attachments: t('attachments'),
    history: t('history'),
    executeRun: t('execute_run'),
    jumpToNext: t('jump_to_next'),
    caseResult: t('case_result'),
    removedFromCase: t('removed_from_case'),
    setFromSteps: t.raw('set_from_steps') as string,
    stepN: t.raw('step_n') as string,
    previousCase: t('previous_case'),
    nextCase: t('next_case'),
    closePanel: t('close_panel'),
    showFolders: t('show_folders'),
    hideFolders: t('hide_folders'),
    clickStepHint: t('click_step_hint'),
    moreResults: t('more_results'),
    more: t('more'),
    createRerun: t('create_rerun'),
    evidenceZip: t('evidence_zip'),
    report: t('report'),
    // {name}, {count}, {plan} are filled in on the page
    rerunName: t.raw('rerun_name') as string,
    rerunFrom: t.raw('rerun_from') as string,
    includeResults: t('include_results'),
    keepAssignee: t('keep_assignee'),
    onePerson: t('one_person'),
    nobody: t('nobody'),
    casesCount: t.raw('cases_count') as string,
    keepsPlanLink: t.raw('keeps_plan_link') as string,
    rerunOf: t('rerun_of'),
    signOff: t('sign_off'),
    signOffTitle: t('sign_off_title'),
    // {count}, {name}, {date} are filled in on the page
    notPassedWarning: t.raw('not_passed_warning') as string,
    commentOptional: t('comment_optional'),
    reopen: t('reopen'),
    reopenTitle: t('reopen_title'),
    reopenReason: t('reopen_reason'),
    signedOff: t('signed_off'),
    signedOffBy: t.raw('signed_off_by') as string,
    asSignedOff: t('as_signed_off'),
    lockedHint: t('locked_hint'),
  };

  const rst = await getTranslations('RunStatus');
  const runStatusMessages: RunStatusMessages = {
    new: rst('new'),
    inProgress: rst('inProgress'),
    underReview: rst('underReview'),
    rejected: rst('rejected'),
    done: rst('done'),
    closed: rst('closed'),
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

  const pt = await getTranslations('Priority');
  const priorityMessages: PriorityMessages = {
    critical: pt('critical'),
    high: pt('high'),
    medium: pt('medium'),
    low: pt('low'),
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

  const ct = await getTranslations('Comments');
  const commentMessages = {
    comments: ct('comments'),
    noComments: ct('no_comments'),
    addComment: ct('add_comment'),
    save: ct('save'),
    cancel: ct('cancel'),
    placeholder: ct('placeholder'),
    notIncludedInRun: ct('not_included_in_run'),
    commentAdded: ct('comment_added'),
    failedToAddComment: ct('failed_to_add_comment'),
    commentUpdated: ct('comment_updated'),
    failedToUpdateComment: ct('failed_to_update_comment'),
    commentDeleted: ct('comment_deleted'),
    failedToDeleteComment: ct('failed_to_delete_comment'),
  };

  const at = await getTranslations('Attachments');
  const attachmentMessages: AttachmentMessages = {
    attachments: at('attachments'),
    noAttachments: at('no_attachments'),
    clickToUpload: at('click_to_upload'),
    orDragAndDrop: at('or_drag_and_drop'),
    maxFileSize: at('max_file_size'),
    download: at('download'),
    close: at('close'),
    delete: at('delete'),
    notIncludedInRun: at('not_included_in_run'),
    attachmentUploaded: at('attachment_uploaded'),
    failedToUploadAttachment: at('failed_to_upload_attachment'),
    attachmentDeleted: at('attachment_deleted'),
    failedToDeleteAttachment: at('failed_to_delete_attachment'),
  };

  // children: the run page renders nothing; the old case links redirect to ?case=
  return (
    <>
      <RunEditor
        projectId={projectId}
        runId={runId}
        messages={messages}
        runStatusMessages={runStatusMessages}
        testRunCaseStatusMessages={testRunCaseStatusMessages}
        priorityMessages={priorityMessages}
        testTypeMessages={testTypeMessages}
        commentMessages={commentMessages}
        attachmentMessages={attachmentMessages}
        historyMessages={await getHistoryMessages()}
        locale={locale}
      />
      {children}
    </>
  );
}
