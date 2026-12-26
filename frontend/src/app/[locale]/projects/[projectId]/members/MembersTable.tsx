import { useState, useMemo, ReactNode } from 'react';
import {
  Button,
  Table,
  TableHeader,
  TableColumn,
  TableBody,
  TableRow,
  TableCell,
  SortDescriptor,
  DropdownTrigger,
  Dropdown,
  DropdownMenu,
  DropdownItem,
  Chip,
} from '@heroui/react';
import { ChevronDown } from 'lucide-react';
import dayjs from 'dayjs';
import { MemberType, UserType } from '@/types/user';
import { AUDITOR_ROLE, memberRoles } from '@/config/selection';
import type { LastSignIn } from '@/types/stats';
import { MembersMessages } from '@/types/member';
import UserAvatar from '@/components/UserAvatar';
import { tableLook } from '@/components/tableLook';

type Props = {
  members: MemberType[];
  isDisabled: boolean;
  /** Undefined while unknown, and for people who can't manage members: they get no such column. */
  lastSignIns?: Map<number, LastSignIn>;
  onChangeRole: (userEdit: UserType, role: number) => void;
  onDeleteMember: (deletedUserId: number) => void;
  messages: MembersMessages;
};

export default function MembersTable({
  members,
  isDisabled,
  lastSignIns,
  onChangeRole,
  onDeleteMember,
  messages,
}: Props) {
  const headerColumns = [
    { name: messages.avatar, uid: 'avatar' },
    { name: messages.email, uid: 'email', sortable: true },
    { name: messages.username, uid: 'username', sortable: true },
    { name: messages.role, uid: 'role', sortable: true },
    ...(isDisabled ? [] : [{ name: messages.lastSignIn, uid: 'lastSignIn' }]),
    { name: messages.delete, uid: 'delete' },
  ];

  const [sortDescriptor, setSortDescriptor] = useState<SortDescriptor>({
    column: 'role',
    direction: 'ascending',
  });

  const sortedItems = useMemo(() => {
    return [...members].sort((a: MemberType, b: MemberType) => {
      const { column } = sortDescriptor;
      const cmp =
        column === 'email' || column === 'username'
          ? a.User[column].localeCompare(b.User[column])
          : Number(a.role) - Number(b.role);

      return sortDescriptor.direction === 'descending' ? -cmp : cmp;
    });
  }, [sortDescriptor, members]);

  // new objects: the table keeps the drawn row of an object it has seen
  const rows = useMemo(() => sortedItems.map((member) => ({ ...member, lastSignIns })), [sortedItems, lastSignIns]);

  const renderCell = (member: MemberType, columnKey: string) => {
    const cellValue = member[columnKey as keyof MemberType];

    switch (columnKey) {
      case 'avatar':
        return <UserAvatar size={24} username={member.User.username} avatarPath={member.User.avatarPath} />;
      case 'email':
        return member.User.email;
      case 'username':
        return (
          <>
            {member.User.username}
            {member.User.isActive === false && (
              <Chip size="sm" variant="flat" className="ms-2">
                {messages.deactivated}
              </Chip>
            )}
          </>
        );
      case 'role':
        // read-only everywhere, whatever the project role
        if (member.User.role === AUDITOR_ROLE) return <span className="px-3">{messages.auditor}</span>;
        return (
          <Dropdown>
            <DropdownTrigger>
              <Button size="sm" isDisabled={isDisabled} variant="light" endContent={<ChevronDown size={16} />}>
                <span className="min-w-16 text-start">{messages[memberRoles[cellValue as number].uid]}</span>
              </Button>
            </DropdownTrigger>
            <DropdownMenu aria-label="test case actions">
              {memberRoles.map((role, index) => (
                <DropdownItem key={index} onPress={() => onChangeRole(member.User, index)}>
                  {messages[role.uid]}
                </DropdownItem>
              ))}
            </DropdownMenu>
          </Dropdown>
        );
      case 'lastSignIn': {
        const at = lastSignIns?.get(member.User.id as number)?.at;
        return (
          <span className="whitespace-nowrap">{at ? dayjs(at).format('YYYY/MM/DD HH:mm') : lastSignIns && '-'}</span>
        );
      }
      case 'delete':
        return (
          <Button
            size="sm"
            isDisabled={isDisabled}
            color="danger"
            className="text-danger-600"
            variant="light"
            onPress={() => {
              if (member.User.id) {
                onDeleteMember(member.User.id);
              }
            }}
          >
            {messages.deleteMember}
          </Button>
        );
      default:
        return cellValue;
    }
  };

  return (
    <>
      <Table
        // the number of columns can't change in a drawn table
        key={String(isDisabled)}
        isCompact
        aria-label="Users table"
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
        <TableBody emptyContent={messages.noMembersFound} items={rows}>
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
