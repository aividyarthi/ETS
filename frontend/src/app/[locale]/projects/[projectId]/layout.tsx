import { getTranslations } from 'next-intl/server';
import ProjectKeyProvider from './ProjectKeyProvider';
import Sidebar from './Sidebar';
import { ProjectMessages } from '@/types/project';

export default async function SidebarLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string; projectId: string }>;
}) {
  const { projectId } = await params;
  const t = await getTranslations('Project');
  const h = await getTranslations('Header');
  const messages: ProjectMessages = {
    toggleSidebar: t('toggle_sidebar'),
    home: t('home'),
    testCases: t('test_cases'),
    testPlans: t('test_plans'),
    testRuns: t('test_runs'),
    members: t('members'),
    settings: t('settings'),
  };

  return (
    <>
      <div className="flex min-h-[calc(100vh-64px)]">
        <Sidebar projectId={projectId} messages={messages} label={t('project')} switchLabel={h('switch_project')} />
        <div className="flex w-full min-w-0">
          <div className="grow min-w-0">
            <ProjectKeyProvider projectId={projectId} projectsLabel={h('projects')}>
              {children}
            </ProjectKeyProvider>
          </div>
        </div>
      </div>
    </>
  );
}
