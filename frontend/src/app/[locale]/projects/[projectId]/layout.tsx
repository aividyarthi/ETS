import { getTranslations } from 'next-intl/server';
import Sidebar from './Sidebar';
import { ProjectMessages } from '@/types/project';

export default async function SidebarLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations('Project');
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
      <div className="flex border-t dark:border-neutral-700 min-h-[calc(100vh-64px)]">
        <Sidebar messages={messages} locale={locale} />
        <div className="flex w-full min-w-0">
          <div className="grow min-w-0">{children}</div>
        </div>
      </div>
    </>
  );
}
