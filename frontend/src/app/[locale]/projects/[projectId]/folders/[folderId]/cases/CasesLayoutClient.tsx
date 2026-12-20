'use client';
import { createContext, ReactNode, useCallback, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import CasesPane from './CasesPane';
import ResizablePanes from '@/components/ResizablePane';
import { useRouter } from '@/src/i18n/routing';
import { CasesMessages } from '@/types/case';
import { PriorityMessages } from '@/types/priority';
import { TestTypeMessages } from '@/types/testType';
import { TestRunCaseStatusMessages } from '@/types/status';
import { LocaleCodeType } from '@/types/locale';

/** What the case panel needs from the table: the shown order, the way back, and a refresh after a save. */
export type CaseNav = {
  ids: number[];
  open: (caseId: number) => void;
  close: () => void;
  isExpanded: boolean;
  setExpanded: (expanded: boolean) => void;
  refreshTable: () => void;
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
  children: ReactNode;
};

export default function CasesLayoutClient({ projectId, folderId, locale, children, ...messageProps }: Props) {
  const { caseId } = useParams<{ caseId?: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [ids, setIds] = useState<number[]>([]);
  const [isExpanded, setExpanded] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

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

  const nav = useMemo(
    () => ({ ids, open, close, isExpanded, setExpanded, refreshTable }),
    [ids, open, close, isExpanded, refreshTable]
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
