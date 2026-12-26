import { useState, useEffect, useMemo, ReactNode } from 'react';
import {
  Table,
  TableHeader,
  TableColumn,
  TableBody,
  TableRow,
  TableCell,
  Button,
  DropdownTrigger,
  Dropdown,
  DropdownMenu,
  DropdownItem,
  SortDescriptor,
} from '@heroui/react';
import { MoreVertical } from 'lucide-react';
import dayjs from 'dayjs';
import { useItemRef } from '../ProjectKeyProvider';
import { Link, NextUiLinkClasses } from '@/src/i18n/routing';
import RunStateChip from '@/components/RunStateChip';
import { tableLook } from '@/components/tableLook';
import { RunStatusMessages } from '@/types/status';
import { RunsMessages, RunType } from '@/types/run';
import { LocaleCodeType } from '@/types/locale';

type Props = {
  projectId: string;
  isDisabled: boolean;
  runs: RunType[];
  /** Undefined: the order the runs came in. */
  sortDescriptor?: SortDescriptor;
  onSortChange: (sort: SortDescriptor) => void;
  onDeleteRun: (runId: number) => void;
  messages: RunsMessages;
  runStatusMessages: RunStatusMessages;
  locale: LocaleCodeType;
};

export default function RunsTable({
  projectId,
  isDisabled,
  runs,
  sortDescriptor,
  onSortChange,
  onDeleteRun,
  messages,
  runStatusMessages,
  locale,
}: Props) {
  const [disabledKeys, setDisabledKeys] = useState<string[]>([]);
  useEffect(() => {
    if (isDisabled) {
      setDisabledKeys(['delete']);
    } else {
      setDisabledKeys([]);
    }
  }, [isDisabled]);

  const headerColumns = [
    { name: messages.id, uid: 'number', sortable: true },
    { name: messages.name, uid: 'name', sortable: true },
    { name: messages.status, uid: 'state', sortable: true },
    { name: messages.lastUpdate, uid: 'updatedAt', sortable: true },
    { name: messages.actions, uid: 'actions' },
  ];

  const itemRef = useItemRef();

  const sortedItems = useMemo(() => {
    if (!sortDescriptor) return runs;
    return [...runs].sort((a: RunType, b: RunType) => {
      const first = a[sortDescriptor.column as keyof RunType] as number;
      const second = b[sortDescriptor.column as keyof RunType] as number;
      const cmp =
        sortDescriptor.column === 'name' ? a.name.localeCompare(b.name) : first < second ? -1 : first > second ? 1 : 0;

      return sortDescriptor.direction === 'descending' ? -cmp : cmp;
    });
  }, [sortDescriptor, runs]);

  const renderCell = (run: RunType, columnKey: string) => {
    const cellValue = run[columnKey as keyof RunType];

    switch (columnKey) {
      case 'number':
        return <span className="whitespace-nowrap">{itemRef('TR', run.number)}</span>;
      case 'name': {
        return (
          <div>
            <Link href={`/projects/${projectId}/runs/${run.id}`} locale={locale} className={NextUiLinkClasses}>
              {cellValue as string}
            </Link>
            {run.description && (
              <div title={run.description} className="max-w-48 truncate text-xs text-default-500 sm:max-w-md">
                {run.description}
              </div>
            )}
          </div>
        );
      }
      case 'state':
        return run.state === null ? '-' : <RunStateChip state={run.state} messages={runStatusMessages} />;
      case 'updatedAt':
        return <span className="whitespace-nowrap">{dayjs(cellValue as string).format('YYYY/MM/DD HH:mm')}</span>;
      case 'actions':
        return (
          <Dropdown>
            <DropdownTrigger>
              <Button isIconOnly radius="full" size="sm" variant="light" aria-label={messages.actions}>
                <MoreVertical size={16} />
              </Button>
            </DropdownTrigger>
            {/* a signed-off (done) run can't be deleted */}
            <DropdownMenu aria-label="run actions" disabledKeys={run.state === 4 ? ['delete'] : disabledKeys}>
              <DropdownItem className="text-danger-600" key="delete" onPress={() => onDeleteRun(run.id)}>
                {messages.deleteRun}
              </DropdownItem>
            </DropdownMenu>
          </Dropdown>
        );
      default:
        return cellValue;
    }
  };

  return (
    <>
      <Table
        isCompact
        aria-label="Runs table"
        classNames={tableLook}
        sortDescriptor={sortDescriptor}
        onSortChange={onSortChange}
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
        <TableBody emptyContent={messages.noRunsFound} items={sortedItems}>
          {(item) => (
            <TableRow key={item.id}>
              {(columnKey) => <TableCell>{renderCell(item, columnKey as string) as ReactNode}</TableCell>}
            </TableRow>
          )}
        </TableBody>
      </Table>
    </>
  );
}
