import { getTranslations } from 'next-intl/server';
import ProjectsPage from './ProjectsPage';
import { PageType } from '@/types/base';
import { LocaleCodeType } from '@/types/locale';
import { ProjectDialogMessages, ProjectsMessages } from '@/types/project';

export default async function Page({ params }: PageType) {
  const { locale } = await params;
  const t = await getTranslations('Projects');
  const messages: ProjectsMessages = {
    projectList: t('project_list'),
    projects: t('projects'),
    folders: t('folders'),
    testCases: t('test_cases'),
    testRuns: t('test_runs'),
    openRuns: t('open_runs'),
    openCount: t.raw('open_count'),
    passRate: t('pass_rate'),
    ofCases: t.raw('of_cases'),
    people: t('people'),
    newProject: t('new_project'),
    id: t('id'),
    publicity: t('publicity'),
    public: t('public'),
    private: t('private'),
    key: t('key'),
    name: t('name'),
    detail: t('detail'),
    lastUpdate: t('last_update'),
    noProjectsFound: t('no_projects_found'),
    archived: t('archived'),
    star: t('star'),
    starred: t('starred'),
    restore: t('restore'),
    welcome: t('welcome'),
    searchProjects: t('search_projects'),
    all: t('all'),
    view: t('view'),
    showCards: t('show_cards'),
    showList: t('show_list'),
    sortBy: t('sort_by'),
    sortUpdated: t('sort_updated'),
    sortName: t('sort_name'),
    sortKey: t('sort_key'),
    profileSettings: (await getTranslations('Auth'))('profile_settings'),
  };

  const pt = await getTranslations('ProjectDialog');
  const projectDialogMessages: ProjectDialogMessages = {
    project: pt('project'),
    projectName: pt('project_name'),
    projectKey: pt('project_key'),
    keyHint: pt('key_hint'),
    keyRule: pt('key_rule'),
    tooLong: pt('too_long'),
    keyLocked: pt('key_locked'),
    projectDetail: pt('project_detail'),
    public: pt('public'),
    private: pt('private'),
    ifYouMakePublic: pt('if_you_make_public'),
    close: pt('close'),
    create: pt('create'),
    update: pt('update'),
    pleaseEnter: pt('please_enter'),
  };

  return (
    <>
      <ProjectsPage
        messages={messages}
        projectDialogMessages={projectDialogMessages}
        locale={locale as LocaleCodeType}
      />
    </>
  );
}
