import { useState, useMemo } from 'react';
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
import { ChevronDown, MoreVertical } from 'lucide-react';
import { isValidAccessUntil } from '../account/validate';
import { UserType, AdminMessages } from '@/types/user';
import { AUDITOR_ROLE, roles } from '@/config/selection';
import UserAvatar from '@/components/UserAvatar';

type Props = {
  users: UserType[];
  myself: UserType | null;
  onChangeRole: (userEdit: UserType, role: number) => void;
  openResetDialog: (user: UserType) => void;
  onSetActive: (user: UserType, active: boolean) => void;
  onChangeEndDate: (user: UserType) => void;
  messages: AdminMessages;
};

export default function UsersTable({
  users,
  myself,
  onChangeRole,
  openResetDialog,
  onSetActive,
  onChangeEndDate,
  messages,
}: Props) {
  const headerColumns = [
    { name: messages.avatar, uid: 'avatar', sortable: false },
    { name: messages.id, uid: 'id', sortable: true },
    { name: messages.email, uid: 'email', sortable: true },
    { name: messages.username, uid: 'username', sortable: true },
    { name: messages.role, uid: 'role', sortable: true },
    { name: messages.status, uid: 'status', sortable: false },
    { name: '', uid: 'actions', sortable: false },
  ];

  const [sortDescriptor, setSortDescriptor] = useState<SortDescriptor>({
    column: 'id',
    direction: 'ascending',
  });

  const sortedItems = useMemo(() => {
    return [...users].sort((a: UserType, b: UserType) => {
      const first = a[sortDescriptor.column as keyof UserType] as number;
      const second = b[sortDescriptor.column as keyof UserType] as number;
      const cmp = first < second ? -1 : first > second ? 1 : 0;

      return sortDescriptor.direction === 'descending' ? -cmp : cmp;
    });
  }, [sortDescriptor, users]);

  const isMyself = (myself: UserType | null, user: UserType) => {
    if (myself && myself.id === user.id) {
      return true;
    } else {
      return false;
    }
  };

  const renderCell = (user: UserType, columnKey: string) => {
    const cellValue = user[columnKey as keyof UserType];

    switch (columnKey) {
      case 'avatar':
        return <UserAvatar size={24} username={user.username} avatarPath={user.avatarPath} />;
      case 'id':
        return <span>{cellValue}</span>;
      case 'email':
        return cellValue;
      case 'name':
        return cellValue;
      case 'role':
        // fixed when the account is created
        if (user.role === AUDITOR_ROLE) return <span className="px-3">{messages.auditor}</span>;
        return (
          <Dropdown>
            <DropdownTrigger>
              <Button
                size="sm"
                isDisabled={isMyself(myself, user)}
                variant="light"
                endContent={<ChevronDown size={16} />}
              >
                <span className="w-20">{messages[roles[cellValue as number].uid]}</span>
              </Button>
            </DropdownTrigger>
            <DropdownMenu aria-label="global role actions">
              {roles.flatMap((role, index) =>
                index === AUDITOR_ROLE
                  ? []
                  : [
                      <DropdownItem key={index} onPress={() => onChangeRole(user, index)}>
                        {messages[role.uid]}
                      </DropdownItem>,
                    ]
              )}
            </DropdownMenu>
          </Dropdown>
        );

      case 'status':
        if (user.isActive !== false && user.accessUntil && !isValidAccessUntil(user.accessUntil)) {
          return (
            <Chip size="sm" variant="flat">
              {messages.accessEnded.replace('{date}', user.accessUntil)}
            </Chip>
          );
        }
        return (
          <div className="flex items-center gap-2 whitespace-nowrap">
            <Chip size="sm" variant="flat" color={user.isActive === false ? 'default' : 'success'}>
              {user.isActive === false ? messages.deactivated : messages.active}
            </Chip>
            {user.isActive !== false && user.accessUntil && messages.until.replace('{date}', user.accessUntil)}
          </div>
        );
      case 'actions':
        return (
          !isMyself(myself, user) && (
            <Dropdown>
              <DropdownTrigger>
                <Button isIconOnly size="sm" className="bg-transparent rounded-full">
                  <MoreVertical size={16} />
                </Button>
              </DropdownTrigger>
              <DropdownMenu aria-label="Static Actions">
                {[
                  ...(user.role === AUDITOR_ROLE
                    ? [
                        <DropdownItem key="endDate" onPress={() => onChangeEndDate(user)}>
                          {messages.changeEndDate}
                        </DropdownItem>,
                      ]
                    : []),
                  <DropdownItem key="edit" onPress={() => openResetDialog(user)}>
                    {messages.resetPassword}
                  </DropdownItem>,
                  <DropdownItem key="active" onPress={() => onSetActive(user, user.isActive === false)}>
                    {user.isActive === false ? messages.reactivate : messages.deactivate}
                  </DropdownItem>,
                ]}
              </DropdownMenu>
            </Dropdown>
          )
        );

      default:
        return cellValue;
    }
  };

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
        aria-label="Users table"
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
        <TableBody emptyContent={messages.noUsersFound} items={sortedItems}>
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
