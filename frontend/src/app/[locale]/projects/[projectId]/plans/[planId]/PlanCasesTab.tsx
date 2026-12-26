'use client';
import { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Button, Chip, Input, Switch, addToast } from '@heroui/react';
import { Filter, FolderTree, ListPlus, Pencil, Search, Trash2 } from 'lucide-react';
import { deleteQuery, fetchPlanCases } from '../plansControl';
import CaseTable from '../../folders/[folderId]/cases/CaseTable';
import { loadTableSettings, saveTableSettings, TableSettings } from '../../folders/[folderId]/cases/caseTableSettings';
import QueryPanel from './QueryPanel';
import { useRouter } from '@/src/i18n/routing';
import { TokenContext } from '@/utils/TokenProvider';
import { logError } from '@/utils/errorHandler';
import useDebounce from '@/utils/useDebounce';
import { LocaleCodeType } from '@/types/locale';
import { CaseTableRowType, CasesMessages } from '@/types/case';
import { PriorityMessages } from '@/types/priority';
import { TestTypeMessages } from '@/types/testType';
import { TestRunCaseStatusMessages } from '@/types/status';
import { PlanCaseRowType, PlanDetailType, PlanQueryType, PlansMessages, QueryKind } from '@/types/plan';

export type CaseTableMessageProps = {
  caseMessages: CasesMessages;
  priorityMessages: PriorityMessages;
  testTypeMessages: TestTypeMessages;
  runCaseStatusMessages: TestRunCaseStatusMessages;
};

type Props = CaseTableMessageProps & {
  projectId: string;
  plan: PlanDetailType;
  onQueriesChange: () => Promise<void>;
  locale: LocaleCodeType;
  messages: PlansMessages;
};

const SETTINGS_KEY = 'plan-cases';
const KIND_ICON = { conditions: Filter, folders: FolderTree, list: ListPlus };

export default function PlanCasesTab({ projectId, plan, onQueriesChange, locale, messages, ...caseTable }: Props) {
  const context = useContext(TokenContext);
  const router = useRouter();
  const canEdit = context.isProjectDeveloper(Number(projectId));
  const [rows, setRows] = useState<PlanCaseRowType[]>([]);
  const [search, setSearch] = useState('');
  const [settings, setSettings] = useState<TableSettings>({ groupByFolder: true, hiddenColumns: [] });
  const [selectedKeys, setSelectedKeys] = useState<Set<number>>(new Set());
  const [panel, setPanel] = useState<{ kind: QueryKind; editing: PlanQueryType | null } | null>(null);

  useEffect(() => setSettings(loadTableSettings(SETTINGS_KEY)), []);
  const changeSettings = (next: TableSettings) => {
    setSettings(next);
    saveTableSettings(SETTINGS_KEY, next);
  };

  const load = useCallback(
    async (term: string) => {
      if (!context.isSignedIn()) return;
      try {
        setRows(await fetchPlanCases(context.token.access_token, String(plan.id), term));
      } catch (error: unknown) {
        logError('Error fetching plan cases', error);
      }
    },
    [context, plan.id]
  );
  // the queries changing (plan reloaded) refreshes the cases too
  useEffect(() => {
    load(search);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load, plan]);
  const debouncedLoad = useDebounce(load as (...args: unknown[]) => void, 300);

  const queryTitles = useMemo(() => new Map(plan.queries.map((q) => [q.id, q.title])), [plan.queries]);
  const extraColumns = [
    {
      key: 'origin',
      label: messages.origin,
      render: (row: CaseTableRowType) => (
        <div className="flex flex-wrap gap-1">
          {(row as PlanCaseRowType).origins.map((id) => (
            <Chip key={id} size="sm" variant="flat">
              {queryTitles.get(id)}
            </Chip>
          ))}
        </div>
      ),
    },
  ];

  const removeQuery = async (queryId: number) => {
    try {
      await deleteQuery(context.token.access_token, String(plan.id), queryId);
      await onQueriesChange();
    } catch (error: unknown) {
      logError('Error deleting query', error);
      addToast({ title: 'Error', color: 'danger', description: context.toastMessages.actionFailed });
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(['conditions', 'folders', 'list'] as const).map((kind) => {
            const Icon = KIND_ICON[kind];
            const label = {
              conditions: messages.addByCondition,
              folders: messages.addByFolder,
              list: messages.addFromList,
            };
            return (
              <Button
                key={kind}
                size="sm"
                variant="bordered"
                startContent={<Icon size={14} />}
                isDisabled={!canEdit}
                onPress={() => setPanel({ kind, editing: null })}
              >
                {label[kind]}
              </Button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Input
            size="sm"
            variant="bordered"
            className="w-64"
            aria-label={messages.search}
            placeholder={messages.search}
            startContent={<Search size={14} />}
            value={search}
            onValueChange={(v) => {
              setSearch(v);
              debouncedLoad(v);
            }}
          />
          <Switch
            size="sm"
            isSelected={settings.groupByFolder}
            onValueChange={(groupByFolder) => changeSettings({ ...settings, groupByFolder })}
          >
            {messages.groupByFolder}
          </Switch>
          <span className="text-sm text-default-500">
            {rows.length} {messages.cases}
          </span>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-divider bg-content1">
        <div className="p-4">
          <h2 className="pb-1 font-semibold">{messages.queries}</h2>
          {plan.queries.length === 0 && <div className="text-sm text-default-500">{messages.noQueries}</div>}
          <ul className="flex flex-col gap-1" data-testid="plan-queries">
            {plan.queries.map((q) => {
              const Icon = KIND_ICON[q.kind];
              return (
                <li key={q.id} className="flex items-center gap-2 text-sm">
                  <Icon size={14} className="text-default-500" />
                  <span className="min-w-0 wrap-anywhere">{q.title}</span>
                  <Button
                    isIconOnly
                    size="sm"
                    variant="light"
                    aria-label={`${messages.edit} ${q.title}`}
                    isDisabled={!canEdit}
                    onPress={() => setPanel({ kind: q.kind, editing: q })}
                  >
                    <Pencil size={14} />
                  </Button>
                  <Button
                    isIconOnly
                    size="sm"
                    variant="light"
                    aria-label={`${messages.delete} ${q.title}`}
                    isDisabled={!canEdit}
                    onPress={() => removeQuery(q.id)}
                  >
                    <Trash2 size={14} />
                  </Button>
                </li>
              );
            })}
          </ul>
        </div>
        <div className="overflow-x-auto">
          <CaseTable
            projectId={projectId}
            rows={rows}
            groupByFolder={settings.groupByFolder}
            hiddenColumns={settings.hiddenColumns}
            selectedKeys={selectedKeys}
            onSelectionChange={setSelectedKeys}
            activeCaseId={null}
            onOpen={(caseId) => {
              const row = rows.find((r) => r.id === caseId);
              if (row) router.push(`/projects/${projectId}/folders/${row.folderId}/cases/${caseId}`, { locale });
            }}
            isDisabled={!canEdit}
            searchTerm={search}
            extraColumns={extraColumns}
            messages={caseTable.caseMessages}
            priorityMessages={caseTable.priorityMessages}
            testTypeMessages={caseTable.testTypeMessages}
            runCaseStatusMessages={caseTable.runCaseStatusMessages}
            locale={locale}
          />
        </div>
      </div>

      {panel && (
        <QueryPanel
          projectId={projectId}
          planId={String(plan.id)}
          kind={panel.kind}
          editing={panel.editing}
          onClose={() => setPanel(null)}
          onSaved={async () => {
            setPanel(null);
            await onQueriesChange();
          }}
          locale={locale}
          messages={messages}
          {...caseTable}
        />
      )}
    </div>
  );
}
