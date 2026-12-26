'use client';
import { ReactNode, useEffect, useMemo, useState } from 'react';
import {
  Button,
  Card,
  CardBody,
  Checkbox,
  Chip,
  ChipProps,
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownTrigger,
  SortDescriptor,
} from '@heroui/react';
import { ChevronDown, ChevronRight, ChevronUp, MoreVertical } from 'lucide-react';
import { table } from '@heroui/theme';
import { useItemRef } from '../../../ProjectKeyProvider';
import { Link, NextUiLinkClasses } from '@/src/i18n/routing';
import { CaseTableRowType, CasesMessages } from '@/types/case';
import { PriorityMessages } from '@/types/priority';
import { TestTypeMessages } from '@/types/testType';
import { TestRunCaseStatusMessages } from '@/types/status';
import TestCasePriority from '@/components/TestCasePriority';
import UserAvatar from '@/components/UserAvatar';
import { testRunCaseStatus, testTypes } from '@/config/selection';
import { highlightSearchTerm } from '@/utils/highlightSearchTerm';
import { onMoveEvent } from '@/utils/testCaseMoveEvent';

export type CaseAction = 'duplicate' | 'copy' | 'move' | 'delete';

export type ExtraColumn = { key: string; label: string; render: (row: CaseTableRowType) => ReactNode };

/** Columns the picker can hide (ID and Title always show). */
export const PICKABLE_COLUMNS = ['owner', 'priority', 'type', 'tags', 'lastResult', 'lastRun'] as const;

// rows are heavy: with 500 drawn, ticking one box took over 2 seconds
const ROWS_STEP = 200;

const SEP = ' › ';
const pathKey = (row: CaseTableRowType) => row.folderPath.join(SEP);

type Group = { key: string; rows: CaseTableRowType[] };

/** Rows sorted by the column, then (when grouping) gathered under their folder path, groups by path. */
export function orderRows(rows: CaseTableRowType[], groupByFolder: boolean, sort: SortDescriptor): Group[] {
  const column = sort.column as keyof CaseTableRowType;
  const sorted = [...rows].sort((a, b) => {
    const x = a[column] as string | number;
    const y = b[column] as string | number;
    const cmp = x < y ? -1 : x > y ? 1 : a.id - b.id;
    return sort.direction === 'descending' ? -cmp : cmp;
  });
  if (!groupByFolder) return [{ key: '', rows: sorted }];
  const groups = new Map<string, CaseTableRowType[]>();
  for (const row of sorted) groups.set(pathKey(row), [...(groups.get(pathKey(row)) ?? []), row]);
  return Array.from(groups.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, groupRows]) => ({ key, rows: groupRows }));
}

type Props = {
  projectId: string;
  rows: CaseTableRowType[];
  groupByFolder: boolean;
  hiddenColumns: string[];
  selectedKeys: Set<number>;
  onSelectionChange: (keys: Set<number>) => void;
  activeCaseId: number | null;
  onOpen: (caseId: number) => void;
  /** The ids in the order shown, for the panel's previous/next. */
  onOrderChange?: (ids: number[]) => void;
  /** The row menu; without it the table has no actions column. */
  onCaseAction?: (action: CaseAction, caseId: number) => void;
  isDisabled: boolean;
  searchTerm?: string;
  extraColumns?: ExtraColumn[];
  messages: CasesMessages;
  priorityMessages: PriorityMessages;
  testTypeMessages: TestTypeMessages;
  runCaseStatusMessages: TestRunCaseStatusMessages;
  locale: string;
};

export default function CaseTable({
  projectId,
  rows,
  groupByFolder,
  hiddenColumns,
  selectedKeys,
  onSelectionChange,
  activeCaseId,
  onOpen,
  onOrderChange,
  onCaseAction,
  isDisabled,
  searchTerm = '',
  extraColumns = [],
  messages,
  priorityMessages,
  testTypeMessages,
  runCaseStatusMessages,
  locale,
}: Props) {
  const classes = table();
  const thClassNames = 'bg-content2 text-default-500 border-b border-divider rounded-none!';
  const tdClassNames = 'py-1! border-b border-divider';
  const itemRef = useItemRef();
  const [sort, setSort] = useState<SortDescriptor>({ column: 'number', direction: 'ascending' });
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  const groups = useMemo(() => orderRows(rows, groupByFolder, sort), [rows, groupByFolder, sort]);
  const orderedIds = useMemo(() => groups.flatMap((g) => g.rows.map((r) => r.id)), [groups]);
  useEffect(() => onOrderChange?.(orderedIds), [orderedIds, onOrderChange]);

  const [shown, setShown] = useState(ROWS_STEP);
  // collapsed folders draw no rows, so they don't use up the limit
  let room = shown;
  const drawn = groups.flatMap((g) => {
    const visible = collapsed.has(g.key) ? [] : g.rows.slice(0, room);
    room -= visible.length;
    // past the limit: the folder comes with Show more
    if (visible.length === 0 && !collapsed.has(g.key)) return [];
    return [{ ...g, visible }];
  });
  const open = groups.reduce((n, g) => n + (collapsed.has(g.key) ? 0 : g.rows.length), 0);

  const columns = [
    { uid: 'number', name: messages.id, sortable: true },
    { uid: 'title', name: messages.title, sortable: true },
    ...(!groupByFolder ? [{ uid: 'folder', name: messages.folder, sortable: false }] : []),
    { uid: 'owner', name: messages.owner, sortable: false },
    { uid: 'priority', name: messages.priority, sortable: true },
    { uid: 'type', name: messages.type, sortable: true },
    { uid: 'tags', name: messages.tags, sortable: false },
    { uid: 'lastResult', name: messages.lastResult, sortable: false },
    { uid: 'lastRun', name: messages.lastRun, sortable: false },
    ...extraColumns.map((c) => ({ uid: c.key, name: c.label, sortable: false })),
    ...(onCaseAction ? [{ uid: 'actions', name: messages.actions, sortable: false }] : []),
  ].filter((c) => !hiddenColumns.includes(c.uid));

  const renderCell = (row: CaseTableRowType, uid: string): ReactNode => {
    switch (uid) {
      case 'number':
        return <span className="whitespace-nowrap">{itemRef('TC', row.number)}</span>;
      case 'title':
        return (
          <Link
            href={`/projects/${projectId}/folders/${row.folderId}/cases/${row.id}`}
            locale={locale}
            className={`${NextUiLinkClasses} block min-w-36`}
            draggable="false"
            onClick={(e) => {
              e.preventDefault();
              onOpen(row.id);
            }}
          >
            {highlightSearchTerm({ text: row.title, searchTerm })}
          </Link>
        );
      case 'folder':
        return <span className="text-default-500">{row.folderPath.join(SEP)}</span>;
      case 'owner':
        return row.owner ? (
          <span className="flex items-center gap-2">
            <UserAvatar size={20} username={row.owner.username} avatarPath={row.owner.avatarPath} />
            {row.owner.username}
          </span>
        ) : null;
      case 'priority':
        return <TestCasePriority priorityValue={row.priority} priorityMessages={priorityMessages} />;
      case 'type':
        return testTypeMessages[testTypes[row.type]?.uid] ?? row.type;
      case 'tags':
        return (
          <div className="flex flex-wrap gap-1">
            {row.Tags?.map((tag) => (
              <Chip size="sm" key={tag.id}>
                {tag.name}
              </Chip>
            ))}
          </div>
        );
      case 'lastResult': {
        const status = row.lastResult && testRunCaseStatus[row.lastResult.status];
        return status ? (
          <Chip size="sm" variant="flat" color={status.color as ChipProps['color']}>
            {runCaseStatusMessages[status.uid]}
          </Chip>
        ) : (
          <span className="text-default-400">{messages.notRun}</span>
        );
      }
      case 'lastRun':
        return row.lastResult ? (
          <Link
            href={`/projects/${projectId}/runs/${row.lastResult.runId}`}
            locale={locale}
            className={NextUiLinkClasses}
          >
            {row.lastResult.runName}
          </Link>
        ) : null;
      case 'actions':
        return (
          <Dropdown>
            <DropdownTrigger>
              <Button isIconOnly radius="full" size="sm" variant="light" aria-label={messages.actions}>
                <MoreVertical size={16} />
              </Button>
            </DropdownTrigger>
            <DropdownMenu
              aria-label="test case actions"
              disabledKeys={isDisabled ? ['duplicate', 'copy', 'move', 'delete'] : []}
              onAction={(key) => onCaseAction?.(key as CaseAction, row.id)}
            >
              <DropdownItem key="duplicate">{messages.duplicate}</DropdownItem>
              <DropdownItem key="copy">{messages.copyTo}</DropdownItem>
              <DropdownItem key="move">{messages.moveTo}</DropdownItem>
              <DropdownItem key="delete" className="text-danger-600">
                {messages.deleteCase}
              </DropdownItem>
            </DropdownMenu>
          </Dropdown>
        );
      default:
        return extraColumns.find((c) => c.key === uid)?.render(row) ?? null;
    }
  };

  const toggleRow = (id: number) => {
    const next = new Set(selectedKeys);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onSelectionChange(next);
  };
  const allSelected = rows.length > 0 && rows.every((r) => selectedKeys.has(r.id));
  const toggleAll = () => onSelectionChange(allSelected ? new Set() : new Set(rows.map((r) => r.id)));
  // a folder group's box picks the cases it holds now
  const toggleFolder = (groupRows: CaseTableRowType[]) => {
    const next = new Set(selectedKeys);
    const all = groupRows.every((r) => next.has(r.id));
    for (const r of groupRows) {
      if (all) next.delete(r.id);
      else next.add(r.id);
    }
    onSelectionChange(next);
  };

  const handleSort = (uid: string) =>
    setSort((prev) => ({
      column: uid,
      direction: prev.column === uid && prev.direction === 'ascending' ? 'descending' : 'ascending',
    }));

  const toggleGroup = (key: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  // drag rows onto a folder in the tree (FoldersPane emits the move event)
  const [dragCount, setDragCount] = useState<number | null>(null);
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });
  const handleDragStart = (e: React.DragEvent, id: number) => {
    e.stopPropagation();
    const ids = selectedKeys.has(id) && selectedKeys.size > 1 ? Array.from(selectedKeys) : [id];
    setDragCount(ids.length);
    e.dataTransfer.setData('application/json', JSON.stringify(ids));
    const img = new window.Image();
    img.src = 'data:image/svg+xml;base64,';
    e.dataTransfer.setDragImage(img, 0, 0);
  };
  useEffect(() => onMoveEvent(() => setDragCount(null)), []);

  return (
    <>
      <table className={classes.table()}>
        <thead className={classes.thead()}>
          <tr className={classes.tr()}>
            <th className={`${classes.th()} ${thClassNames}`}>
              <Checkbox aria-label="select all" isSelected={allSelected} onChange={toggleAll} />
            </th>
            {columns.map((column) => (
              <th
                key={column.uid}
                className={`${classes.th()} ${thClassNames}`}
                onClick={() => column.sortable && handleSort(column.uid)}
                style={{ cursor: column.sortable ? 'pointer' : 'default' }}
              >
                <div className="flex items-center gap-1">
                  {column.name}
                  {column.sortable &&
                    sort.column === column.uid &&
                    (sort.direction === 'ascending' ? <ChevronUp size={14} /> : <ChevronDown size={14} />)}
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className={classes.tbody()}>
          {drawn.map((group) => (
            <GroupRows key={group.key}>
              {groupByFolder && (
                <tr className="bg-default-100/60 border-b border-divider" data-testid="folder-group">
                  <td colSpan={columns.length + 1} className="py-1 px-2">
                    <div className="flex items-center gap-2">
                      <Checkbox
                        aria-label={`select folder ${group.key}`}
                        isSelected={group.rows.every((r) => selectedKeys.has(r.id))}
                        onChange={() => toggleFolder(group.rows)}
                      />
                      <button
                        type="button"
                        className="flex items-center gap-1 text-sm font-semibold"
                        onClick={() => toggleGroup(group.key)}
                      >
                        {collapsed.has(group.key) ? <ChevronRight size={16} /> : <ChevronDown size={16} />}
                        {group.key}
                        <span className="text-default-500 font-normal">({group.rows.length})</span>
                      </button>
                    </div>
                  </td>
                </tr>
              )}
              {group.visible.map((row) => (
                <tr
                  key={row.id}
                  draggable={!isDisabled}
                  data-active={row.id === activeCaseId}
                  className={`${classes.tr()} cursor-pointer hover:bg-default-100/50 data-[active=true]:bg-primary/5 dark:data-[active=true]:bg-primary/15`}
                  onDragStart={(e) => handleDragStart(e, row.id)}
                  onDrag={(e) => setMousePos({ x: e.clientX, y: e.clientY })}
                  onDragEnd={() => setDragCount(null)}
                  style={{ opacity: dragCount ? 0.5 : 1 }}
                >
                  <td
                    className={`${classes.td()} ${tdClassNames} ${row.id === activeCaseId ? 'shadow-[inset_3px_0_0_hsl(var(--heroui-primary))]' : ''}`}
                  >
                    <Checkbox
                      aria-label={`select ${row.id}`}
                      isSelected={selectedKeys.has(row.id)}
                      onChange={() => toggleRow(row.id)}
                    />
                  </td>
                  {columns.map((column) => (
                    <td key={column.uid} className={`${classes.td()} ${tdClassNames}`}>
                      {renderCell(row, column.uid)}
                    </td>
                  ))}
                </tr>
              ))}
            </GroupRows>
          ))}
        </tbody>
      </table>

      {open > shown && (
        <div className="flex justify-center items-center gap-4 py-4 text-sm text-default-500">
          <span>{messages.showingCases.replace('{shown}', String(shown)).replace('{total}', String(open))}</span>
          <Button size="sm" variant="flat" onPress={() => setShown(shown + ROWS_STEP)}>
            {messages.showMore}
          </Button>
        </div>
      )}

      {rows.length === 0 && (
        <div className="flex justify-center items-center w-full h-48 text-default-500">
          <div>{messages.noCasesFound}</div>
        </div>
      )}

      {dragCount !== null && (
        <Card className="fixed" style={{ left: mousePos.x, top: mousePos.y, pointerEvents: 'none' }}>
          <CardBody>
            <p>
              {dragCount} {messages.casesSelected}
            </p>
          </CardBody>
        </Card>
      )}
    </>
  );
}

const GroupRows = ({ children }: { children: ReactNode }) => <>{children}</>;
