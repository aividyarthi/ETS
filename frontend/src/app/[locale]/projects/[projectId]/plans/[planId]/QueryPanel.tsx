'use client';
import { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  Button,
  Checkbox,
  Drawer,
  DrawerBody,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  Input,
  Select,
  SelectItem,
  addToast,
} from '@heroui/react';
import { Search } from 'lucide-react';
import { useItemRef } from '../../ProjectKeyProvider';
import { addQuery, previewQuery, updateQuery } from '../plansControl';
import CaseTable from '../../folders/[folderId]/cases/CaseTable';
import { fetchFolders } from '../../folders/foldersControl';
import { fetchProjectMembersForRun } from '../../runs/runsControl';
import type { CaseTableMessageProps } from './PlanCasesTab';
import { automationStatus, priorities, testTypes } from '@/config/selection';
import { TokenContext } from '@/utils/TokenProvider';
import { fetchCaseTable } from '@/utils/caseControl';
import { fetchTags } from '@/utils/tagsControls';
import { logError } from '@/utils/errorHandler';
import useDebounce from '@/utils/useDebounce';
import { LocaleCodeType } from '@/types/locale';
import { CaseTableRowType } from '@/types/case';
import { FolderType } from '@/types/folder';
import { MemberType } from '@/types/user';
import { PlanConditions, PlanQueryType, PlansMessages, QueryInput, QueryKind } from '@/types/plan';

type Props = CaseTableMessageProps & {
  projectId: string;
  planId: string;
  kind: QueryKind;
  /** null: a new query. */
  editing: PlanQueryType | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
  locale: LocaleCodeType;
  messages: PlansMessages;
};

type Option = { key: string; label: string };
const NOBODY = 'nobody';

/** Folders sorted by path, each with its depth for indenting; a parent cycle stops the walk. */
function folderOptions(folders: FolderType[]): { id: number; name: string; path: string; depth: number }[] {
  const byId = new Map(folders.map((f) => [f.id, f]));
  const chain = (f: FolderType) => {
    const names: string[] = [];
    const seen = new Set<number>();
    for (let cur: FolderType | undefined = f; cur && !seen.has(cur.id); cur = byId.get(cur.parentFolderId ?? -1)) {
      seen.add(cur.id);
      names.unshift(cur.name);
    }
    return names;
  };
  return folders
    .map((f) => {
      const names = chain(f);
      return { id: f.id, name: f.name, path: names.join(' › '), depth: names.length - 1 };
    })
    .sort((a, b) => a.path.localeCompare(b.path));
}

/** The query the panel's state describes, or null while it is still empty. */
function toQuery(
  kind: QueryKind,
  title: string,
  caseIds: number[],
  folderIds: number[],
  c: PlanConditions
): QueryInput | null {
  const t = title.trim() || undefined;
  if (kind === 'list') return caseIds.length ? { kind, title: t, caseIds } : null;
  if (kind === 'folders') return folderIds.length ? { kind, title: t, folderIds } : null;
  const conditions = Object.fromEntries(Object.entries(c).filter(([, v]) => v && v.length)) as PlanConditions;
  return Object.keys(conditions).length ? { kind, title: t, conditions } : null;
}

export default function QueryPanel({
  projectId,
  planId,
  kind,
  editing,
  onClose,
  onSaved,
  locale,
  messages,
  ...caseTable
}: Props) {
  const context = useContext(TokenContext);
  const itemRef = useItemRef();
  const jwt = context.token.access_token;
  const [title, setTitle] = useState(editing?.title ?? '');
  const [caseIds, setCaseIds] = useState<Set<number>>(new Set(editing?.caseIds ?? []));
  const [folderIds, setFolderIds] = useState<number[]>(editing?.folderIds ?? []);
  const [conditions, setConditions] = useState<PlanConditions>(editing?.conditions ?? {});
  const [folders, setFolders] = useState<FolderType[]>([]);
  const [tags, setTags] = useState<{ id: number; name: string }[]>([]);
  const [members, setMembers] = useState<MemberType[]>([]);
  const [tableRows, setTableRows] = useState<CaseTableRowType[]>([]);
  const [search, setSearch] = useState('');
  const [preview, setPreview] = useState<CaseTableRowType[] | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!context.isSignedIn()) return;
    fetchFolders(jwt, Number(projectId))
      .then(setFolders)
      .catch((e: unknown) => logError('Error fetching folders', e));
    if (kind === 'conditions') {
      fetchTags(jwt, projectId)
        .then(setTags)
        .catch((e: unknown) => logError('Error fetching tags', e));
      fetchProjectMembersForRun(jwt, projectId).then(setMembers);
    }
  }, [context, jwt, projectId, kind]);

  const loadTable = useCallback(
    async (term: string) => {
      try {
        setTableRows((await fetchCaseTable(jwt, projectId, null, { search: term })).cases);
      } catch (e: unknown) {
        logError('Error fetching cases', e);
      }
    },
    [jwt, projectId]
  );
  useEffect(() => {
    if (kind === 'list' && context.isSignedIn()) loadTable('');
  }, [kind, context, loadTable]);
  const debouncedTable = useDebounce(loadTable as (...args: unknown[]) => void, 300);

  const query = useMemo(
    () => toQuery(kind, title, Array.from(caseIds), folderIds, conditions),
    [kind, title, caseIds, folderIds, conditions]
  );

  // live list of matching cases while editing a conditions or folders query
  const runPreview = useCallback(
    async (q: QueryInput | null) => {
      if (!q) return setPreview(null);
      try {
        setPreview(await previewQuery(jwt, projectId, q));
      } catch (e: unknown) {
        logError('Error previewing query', e);
      }
    },
    [jwt, projectId]
  );
  const debouncedPreview = useDebounce(runPreview as (...args: unknown[]) => void, 300);
  useEffect(() => {
    if (kind !== 'list') debouncedPreview(query);
  }, [kind, query, debouncedPreview]);

  const save = async () => {
    if (!query) return;
    setIsSaving(true);
    try {
      if (editing) await updateQuery(jwt, planId, editing.id, query);
      else await addQuery(jwt, planId, query);
      await onSaved();
    } catch (e: unknown) {
      logError('Error saving query', e);
      addToast({ title: 'Error', color: 'danger', description: e instanceof Error ? e.message : String(e) });
    } finally {
      setIsSaving(false);
    }
  };

  const automationLabels: Record<string, string> = {
    automated: caseTable.caseMessages.automated,
    'automation-not-required': caseTable.caseMessages.automationNotRequired,
    'cannot-be-automated': caseTable.caseMessages.cannotBeAutomated,
    obsolete: caseTable.caseMessages.obsolete,
  };
  const sortedFolders = folderOptions(folders);
  const fields: { key: keyof PlanConditions; label: string; options: Option[] }[] = [
    {
      key: 'priority',
      label: messages.priority,
      options: priorities.map((p, i) => ({ key: String(i), label: caseTable.priorityMessages[p.uid] })),
    },
    {
      key: 'type',
      label: messages.type,
      options: testTypes.map((t, i) => ({ key: String(i), label: caseTable.testTypeMessages[t.uid] })),
    },
    {
      key: 'automationStatus',
      label: messages.automation,
      options: automationStatus.map((a, i) => ({ key: String(i), label: automationLabels[a.uid] })),
    },
    {
      key: 'ownerUserId',
      label: messages.owner,
      options: [
        { key: NOBODY, label: messages.nobody },
        ...members.map((m) => ({ key: String(m.User.id), label: m.User.username })),
      ],
    },
    { key: 'tagIds', label: messages.tags, options: tags.map((t) => ({ key: String(t.id), label: t.name })) },
    {
      key: 'folderIds',
      label: messages.folders,
      options: sortedFolders.map((f) => ({ key: String(f.id), label: f.path })),
    },
  ];
  const toKeys = (values: (number | null)[] = []) => values.map((v) => (v === null ? NOBODY : String(v)));
  const fromKeys = (keys: string[]) => keys.map((k) => (k === NOBODY ? null : Number(k)));

  const heading = { conditions: messages.addByCondition, folders: messages.addByFolder, list: messages.addFromList }[
    kind
  ];

  return (
    <Drawer isOpen onOpenChange={(open) => !open && onClose()} placement="right" size={kind === 'list' ? '5xl' : '2xl'}>
      <DrawerContent>
        <DrawerHeader>{heading}</DrawerHeader>
        <DrawerBody>
          <Input
            size="sm"
            variant="bordered"
            label={messages.queryTitle}
            description={messages.queryTitleHint}
            value={title}
            onValueChange={setTitle}
          />

          {kind === 'conditions' &&
            fields.map((field) => (
              <Select
                key={field.key}
                size="sm"
                variant="bordered"
                label={field.label}
                selectionMode="multiple"
                listboxProps={{ escapeKeyBehavior: 'none' }} // Esc closes the list; by default it also clears the picks
                selectedKeys={toKeys(conditions[field.key])}
                onSelectionChange={(keys) =>
                  setConditions((prev) => ({
                    ...prev,
                    [field.key]: fromKeys(Array.from(keys as Set<string>)),
                  }))
                }
              >
                {field.options.map((o) => (
                  <SelectItem key={o.key}>{o.label}</SelectItem>
                ))}
              </Select>
            ))}

          {kind === 'folders' && (
            <div className="flex flex-col gap-1" data-testid="folder-checkboxes">
              {sortedFolders.map((f) => (
                <Checkbox
                  key={f.id}
                  size="sm"
                  style={{ marginLeft: f.depth * 20 }}
                  isSelected={folderIds.includes(f.id)}
                  onValueChange={(on) =>
                    setFolderIds((prev) => (on ? [...prev, f.id] : prev.filter((id) => id !== f.id)))
                  }
                >
                  {f.name}
                </Checkbox>
              ))}
            </div>
          )}

          {kind === 'list' && (
            <>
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
                  debouncedTable(v);
                }}
              />
              <div className="text-sm text-default-500">
                {messages.selectedCases}: {caseIds.size}
              </div>
              <CaseTable
                projectId={projectId}
                rows={tableRows}
                groupByFolder
                hiddenColumns={['lastResult', 'lastRun', 'tags']}
                selectedKeys={caseIds}
                onSelectionChange={setCaseIds}
                activeCaseId={null}
                onOpen={(id) =>
                  setCaseIds((prev) => {
                    const next = new Set(prev);
                    if (next.has(id)) next.delete(id);
                    else next.add(id);
                    return next;
                  })
                }
                isDisabled={false}
                searchTerm={search}
                messages={caseTable.caseMessages}
                priorityMessages={caseTable.priorityMessages}
                testTypeMessages={caseTable.testTypeMessages}
                runCaseStatusMessages={caseTable.runCaseStatusMessages}
                locale={locale}
              />
            </>
          )}

          {kind !== 'list' && (
            <div data-testid="query-preview">
              <div className="text-sm font-semibold pt-2">
                {messages.matchingCases}
                {preview && ` (${preview.length})`}
              </div>
              {!query && <div className="text-sm text-default-500">{messages.chooseAtLeastOne}</div>}
              <ul className="text-sm">
                {preview?.map((row) => (
                  <li key={row.id} className="flex gap-2">
                    <span className="text-default-500 whitespace-nowrap">{itemRef('TC', row.number)}</span>
                    <span>{row.title}</span>
                    <span className="text-default-400">{row.folderPath.join(' › ')}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </DrawerBody>
        <DrawerFooter>
          <Button variant="light" onPress={onClose}>
            {messages.close}
          </Button>
          <Button color="primary" isLoading={isSaving} isDisabled={!query} onPress={save}>
            {messages.save}
          </Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
