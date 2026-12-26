import { getTranslations } from 'next-intl/server';
import type { CreateRunMessages } from '@/types/run';

/** Server-side: the Create test run panel's messages (cases screen and plan page). */
export async function getCreateRunMessages(): Promise<CreateRunMessages> {
  const rt = await getTranslations('Runs');
  return {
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
    tooLong: (await getTranslations('ProjectDialog'))('too_long'),
    close: rt('close'),
    create: rt('create'),
  };
}
