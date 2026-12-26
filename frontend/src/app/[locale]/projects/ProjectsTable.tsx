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
import { LocaleCodeType } from '@/types/locale';

type Props = {
  projects: ProjectType[];
  messages: ProjectsMessages;
  locale: LocaleCodeType;
  /** Given for the archived projects: no links, when each was archived, and a Restore button. */
  onRestore?: (projectId: number) => void;
};

export default function ProjectsTable({ projects, messages, locale, onRestore }: Props) {
  const headerColumns = [
    { name: messages.id, uid: 'id', sortable: true },
    { name: messages.key, uid: 'key', sortable: true },
    { name: messages.publicity, uid: 'isPublic', sortable: true },
    { name: messages.name, uid: 'name', sortable: true },
    ...(onRestore
      ? [
          { name: messages.archived, uid: 'deletedAt', sortable: true },
          { name: messages.restore, uid: 'actions', sortable: false },
        ]
      : [{ name: messages.lastUpdate, uid: 'updatedAt', sortable: true }]),
  ];

  const [sortDescriptor, setSortDescriptor] = useState<SortDescriptor>({
    column: 'id',
    direction: 'ascending',
  });

  const sortedItems = useMemo(() => {
    return [...projects].sort((a: ProjectType, b: ProjectType) => {
      const first = a[sortDescriptor.column as keyof ProjectType] as number;
      const second = b[sortDescriptor.column as keyof ProjectType] as number;
      const cmp = first < second ? -1 : first > second ? 1 : 0;

      return sortDescriptor.direction === 'descending' ? -cmp : cmp;
    });
  }, [sortDescriptor, projects]);

  const truncateText = (text: string, maxLength: number) => {
    return text.length > maxLength ? text.slice(0, maxLength) + '...' : text;
  };

  const renderCell = useCallback(
    (project: ProjectType, columnKey: string): ReactNode => {
      const cellValue = project[columnKey as keyof ProjectType];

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
            <div>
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
          return <span>{dayjs(cellValue as number).format('YYYY/MM/DD HH:mm')}</span>;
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
    [locale, messages.archived, messages.private, messages.public, messages.restore, onRestore]
  );

  const classNames = useMemo(
    () => ({
      wrapper: ['max-w-3xl'],
      th: ['bg-transparent', 'text-default-500', 'border-b', 'border-divider'],
      td: [
        // changing the rows border radius
        // first
        'first:group-data-[first=true]:before:rounded-none',
        'last:group-data-[first=true]:before:rounded-none',
        // middle
        'group-data-[middle=true]:before:rounded-none',
        // last
        'first:group-data-[last=true]:before:rounded-none',
        'last:group-data-[last=true]:before:rounded-none',
      ],
    }),
    []
  );

  return (
    <>
      <Table
        isCompact
        aria-label={onRestore ? messages.archived : 'Projects table'}
        classNames={classNames}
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
        <TableBody emptyContent={messages.noProjectsFound} items={sortedItems}>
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
