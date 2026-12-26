import { getTranslations } from 'next-intl/server';
import FoldersPane from './FoldersPane';
import FoldersProvider from './FoldersProvider';
import ResizablePanes from '@/components/ResizablePane';

export default async function FoldersLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ projectId: string; locale: string }>;
}) {
  const { projectId, locale } = await params;
  const t = await getTranslations('Folders');
  const messages = {
    folder: t('folder'),
    folders: t('folders'),
    newFolder: t('new_folder'),
    editFolder: t('edit_folder'),
    deleteFolder: t('delete_folder'),
    folderName: t('folder_name'),
    folderDetail: t('folder_detail'),
    close: t('close'),
    create: t('create'),
    update: t('update'),
    pleaseEnter: t('please_enter'),
    tooLong: (await getTranslations('ProjectDialog'))('too_long'),
    delete: t('delete'),
    areYouSure: t('are_you_sure'),
    allTestCases: t('all_test_cases'),
  };

  return (
    <FoldersProvider>
      <ResizablePanes
        minLeftWidth={15}
        minRightWidth={40}
        defaultLeftWidth={20}
        leftPane={<FoldersPane projectId={projectId} messages={messages} locale={locale} />}
        rightPane={children}
      />
    </FoldersProvider>
  );
}
