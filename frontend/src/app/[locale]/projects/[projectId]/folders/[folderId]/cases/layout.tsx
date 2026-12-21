import CasesLayoutClient from './CasesLayoutClient';
import { LocaleCodeType } from '@/types/locale';
import { getCaseTableMessages } from '@/utils/caseTableMessages';
import { getCreateRunMessages } from '@/utils/createRunMessages';

export default async function CasesLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ projectId: string; folderId: string; locale: string }>;
}) {
  const { projectId, folderId, locale } = await params;
  const { messages, priorityMessages, testTypeMessages, runCaseStatusMessages } = await getCaseTableMessages();

  const createRunMessages = await getCreateRunMessages();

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
