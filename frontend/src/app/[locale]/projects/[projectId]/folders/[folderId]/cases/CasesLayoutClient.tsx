'use client';
import { createContext, ReactNode, useCallback, useContext, useMemo, useState } from 'react';
import { addToast } from '@heroui/react';
import { useParams, useSearchParams } from 'next/navigation';
import CasesPane from './CasesPane';
import ResizablePanes from '@/components/ResizablePane';
import { useRouter } from '@/src/i18n/routing';
import { CasesMessages } from '@/types/case';
import { PriorityMessages } from '@/types/priority';
import { TestTypeMessages } from '@/types/testType';
import { TestRunCaseStatusMessages } from '@/types/status';
import { LocaleCodeType } from '@/types/locale';
import { CreateRunMessages } from '@/types/run';
import { TokenContext } from '@/utils/TokenProvider';
import { createCase } from '@/utils/caseControl';
import { logError } from '@/utils/errorHandler';
import { emitCasesChanged } from '@/utils/testCaseMoveEvent';

/** What the case panel needs from the table: the shown order, the way back, and a refresh after a save. */
export type CaseNav = {
  ids: number[];
  open: (caseId: number) => void;
  close: () => void;
  isExpanded: boolean;
  setExpanded: (expanded: boolean) => void;
  refreshTable: () => void;
  /** Creates an untitled case in the folder and opens it. */
  create: (folderId: number) => Promise<void>;
  /** The case `create` opened last: its panel offers Create & Next. */
  newCaseId: number | null;
};

export const CaseNavContext = createContext<CaseNav | null>(null);

type Props = {
  projectId: string;
  folderId: string;
  locale: LocaleCodeType;
  messages: CasesMessages;
  priorityMessages: PriorityMessages;
  testTypeMessages: TestTypeMessages;
  runCaseStatusMessages: TestRunCaseStatusMessages;
  createRunMessages: CreateRunMessages;
  children: ReactNode;
};

export default function CasesLayoutClient({ projectId, folderId, locale, children, ...messageProps }: Props) {
  const { caseId } = useParams<{ caseId?: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [ids, setIds] = useState<number[]>([]);
  const [isExpanded, setExpanded] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [newCaseId, setNewCaseId] = useState<number | null>(null);
  const context = useContext(TokenContext);

  // the table's folder segment (a folder id or `all`) and filters stay in the URL while cases are opened
  const casesPath = `/projects/${projectId}/folders/${folderId}/cases`;
  const query = searchParams.toString() ? `?${searchParams.toString()}` : '';
  const open = useCallback(
    (id: number) => router.push(`${casesPath}/${id}${query}`, { locale, scroll: false }),
    [router, casesPath, query, locale]
  );
  const close = useCallback(() => {
    setExpanded(false);
    router.push(`${casesPath}${query}`, { locale, scroll: false });
  }, [router, casesPath, query, locale]);
  const refreshTable = useCallback(() => setRefreshKey((k) => k + 1), []);
  const untitled = messageProps.messages.untitledCase;
  const create = useCallback(
    async (targetFolderId: number) => {
      try {
        const created = await createCase(context.token.access_token, String(targetFolderId), untitled, '');
        setNewCaseId(created.id);
        refreshTable();
        emitCasesChanged();
        open(created.id);
      } catch (error: unknown) {
        logError('Error creating case', error);
        addToast({ title: 'Error', color: 'danger', description: context.toastMessages.actionFailed });
      }
    },
    [context, untitled, refreshTable, open]
  );

  const nav = useMemo(
    () => ({ ids, open, close, isExpanded, setExpanded, refreshTable, create, newCaseId }),
    [ids, open, close, isExpanded, refreshTable, create, newCaseId]
  );

  return (
    <CaseNavContext.Provider value={nav}>
      <ResizablePanes
        minLeftWidth={25}
        minRightWidth={30}
        defaultLeftWidth={50}
        isRightHidden={!caseId}
        isLeftHidden={Boolean(caseId) && isExpanded}
        leftPane={
          <CasesPane
            projectId={projectId}
            folderId={folderId}
            locale={locale}
            activeCaseId={caseId ? Number(caseId) : null}
            onOpen={open}
            onOrderChange={setIds}
            refreshKey={refreshKey}
            {...messageProps}
          />
        }
        rightPane={children}
      />
    </CaseNavContext.Provider>
  );
}
