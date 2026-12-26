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
    restore: t('restore'),
  };

  const pt = await getTranslations('ProjectDialog');
  const projectDialogMessages: ProjectDialogMessages = {
    project: pt('project'),
    projectName: pt('project_name'),
    projectKey: pt('project_key'),
    keyHint: pt('key_hint'),
    keyRule: pt('key_rule'),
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
