import { getTranslations } from 'next-intl/server';
import CasesLayoutClient from './CasesLayoutClient';
import { LocaleCodeType } from '@/types/locale';
import { CreateRunMessages } from '@/types/run';
import { getCaseTableMessages } from '@/utils/caseTableMessages';

export default async function CasesLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ projectId: string; folderId: string; locale: string }>;
}) {
  const { projectId, folderId, locale } = await params;
  const { messages, priorityMessages, testTypeMessages, runCaseStatusMessages } = await getCaseTableMessages();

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
