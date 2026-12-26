import { useState, useMemo, useCallback, ReactNode } from 'react';
import {
  Button,
  Chip,
  Table,
  TableHeader,
  TableColumn,
  TableBody,
  TableRow,
  TableCell,
  SortDescriptor,
} from '@heroui/react';
import dayjs from 'dayjs';
import { Link, NextUiLinkClasses } from '@/src/i18n/routing';
import { ProjectType, ProjectsMessages } from '@/types/project';
import PublicityChip from '@/components/PublicityChip';
import StarButton from '@/components/StarButton';
import { tableLook } from '@/components/tableLook';
import { LocaleCodeType } from '@/types/locale';
import type { ProjectStats } from '@/types/stats';
import { passRate } from '@/utils/passRate';

type Props = {
  projects: ProjectType[];
  messages: ProjectsMessages;
  locale: LocaleCodeType;
  /** Undefined for an auditor and while unknown: there are then no stars. */
  starred?: Set<number>;
  /** Undefined while there are none: the table then has no columns for them. */
  stats?: Map<number, ProjectStats>;
  onStar?: (projectId: number, isStarred: boolean) => void;
  /** Given for the archived projects: no links, when each was archived, and a Restore button. */
  onRestore?: (projectId: number) => void;
};

type Row = ProjectType &
  Partial<Pick<ProjectStats, 'folders' | 'cases' | 'runs' | 'passedCases'>> & { passRate: number };

export default function ProjectsTable({ projects, messages, locale, starred, stats, onStar, onRestore }: Props) {
  const headerColumns = [
    { name: messages.id, uid: 'id', sortable: true },
    { name: messages.key, uid: 'key', sortable: true },
    { name: messages.publicity, uid: 'isPublic', sortable: true },
    { name: messages.name, uid: 'name', sortable: true },
    ...(stats
      ? [
          { name: messages.folders, uid: 'folders', sortable: true },
          { name: messages.testCases, uid: 'cases', sortable: true },
          { name: messages.testRuns, uid: 'runs', sortable: true },
          { name: messages.passRate, uid: 'passRate', sortable: true },
        ]
      : []),
    ...(onRestore
      ? [
          { name: messages.archived, uid: 'deletedAt', sortable: true },
          { name: messages.restore, uid: 'actions', sortable: false },
        ]
      : [{ name: messages.lastUpdate, uid: 'updatedAt', sortable: true }]),
    ...(starred ? [{ name: messages.starred, uid: 'star', sortable: false }] : []),
  ];

  const [sortDescriptor, setSortDescriptor] = useState<SortDescriptor>({
    column: 'id',
    direction: 'ascending',
  });

  // new objects: the table keeps the drawn row of an object it has seen
  const rows = useMemo(() => {
    const items: Row[] = projects.map((project) => {
      const { folders, cases, runs, passedCases } = stats?.get(project.id) ?? {};
      const share = cases ? (passedCases ?? 0) / cases : -1; // no cases: below 0%
      return { ...project, folders, cases, runs, passedCases, passRate: share };
    });
    return items.sort((a, b) => {
      const first = a[sortDescriptor.column as keyof Row] as number;
      const second = b[sortDescriptor.column as keyof Row] as number;
      const cmp = first < second ? -1 : first > second ? 1 : 0;

      return sortDescriptor.direction === 'descending' ? -cmp : cmp;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- starred: the rows must be drawn again
  }, [sortDescriptor, projects, stats, starred]);

  const truncateText = (text: string, maxLength: number) => {
    return text.length > maxLength ? text.slice(0, maxLength) + '...' : text;
  };

  const renderCell = useCallback(
    (project: Row, columnKey: string): ReactNode => {
      const cellValue = project[columnKey as keyof Row];

      switch (columnKey) {
        case 'id':
          return <span>{cellValue as number}</span>;
        case 'isPublic':
          return (
            <PublicityChip
              isPublic={cellValue as boolean}
              publicText={messages.public}
              privateText={messages.private}
            />
          );
        case 'name': {
          const maxLength = 30;
          const truncatedDetail = truncateText(project.detail ?? '', maxLength);
          return (
            <div className="min-w-40 wrap-anywhere">
              {onRestore ? (
                <span>{project.name}</span>
              ) : (
                <Link href={`/projects/${project.id}/home`} locale={locale} className={NextUiLinkClasses}>
                  {project.name}
                </Link>
              )}
              {!onRestore && project.deletedAt && (
                <Chip size="sm" variant="flat" className="ms-2">
                  {messages.archived}
                </Chip>
              )}
              <div className="text-xs text-default-500">
                <div>{truncatedDetail}</div>
              </div>
            </div>
          );
        }
        case 'updatedAt':
        case 'deletedAt':
          return <span className="whitespace-nowrap">{dayjs(cellValue as number).format('YYYY/MM/DD HH:mm')}</span>;
        case 'passRate':
          return project.cases === undefined ? null : passRate(project.passedCases ?? 0, project.cases);
        case 'star':
          return (
            <StarButton
              label={`${messages.star}: ${project.name}`}
              isStarred={!!starred?.has(project.id)}
              onChange={(isStarred) => onStar?.(project.id, isStarred)}
            />
          );
        case 'actions':
          return (
            <Button size="sm" variant="flat" onPress={() => onRestore?.(project.id)}>
              {messages.restore}
            </Button>
          );
        default:
          return cellValue as string;
      }
    },
    [locale, messages, onRestore, onStar, starred]
  );

  return (
    <>
      <Table
        // the number of columns can't change in a drawn table
        key={`${!!starred} ${!!stats}`}
        isCompact
        aria-label={onRestore ? messages.archived : 'Projects table'}
        classNames={tableLook}
        sortDescriptor={sortDescriptor}
        onSortChange={setSortDescriptor}
      >
        <TableHeader columns={headerColumns}>
          {(column) => (
            <TableColumn
              key={column.uid}
              align={column.uid === 'actions' ? 'center' : 'start'}
              allowsSorting={column.sortable}
            >
              {column.name}
            </TableColumn>
          )}
        </TableHeader>
        <TableBody emptyContent={messages.noProjectsFound} items={rows}>
          {(item) => (
            <TableRow key={item.id}>
              {(columnKey) => <TableCell>{renderCell(item, columnKey as string)}</TableCell>}
            </TableRow>
          )}
        </TableBody>
      </Table>
    </>
  );
}
