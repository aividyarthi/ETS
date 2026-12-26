'use client';
import { useState, useEffect, useContext } from 'react';
import { Button, Input, Tab, Tabs, addToast } from '@heroui/react';
import { ClipboardCheck, History, Plus, Search, Shield, User, Users } from 'lucide-react';
import { filterUsers } from './filterUsers';
import UsersTable from './UsersTable';
import PasswordResetDialog from './PasswordResetDialog';
import AddUserDialog, { type NewUser } from './AddUserDialog';
import AccessUntilDialog from './AccessUntilDialog';
import DeleteConfirmDialog from '@/components/DeleteConfirmDialog';
import PageHeader from '@/components/PageHeader';
import StatCard from '@/components/StatCard';
import { tabsLook } from '@/components/tableLook';
import { UserType, AdminMessages } from '@/types/user';
import { TokenContext } from '@/utils/TokenProvider';
import { Link, useRouter } from '@/src/i18n/routing';
import Config from '@/config/config';
import { LocaleCodeType } from '@/types/locale';
import { updateUserRole, adminResetPassword } from '@/utils/usersControl';
import { roles } from '@/config/selection';
import type { LastSignIn } from '@/types/stats';
import { fetchLastSignIns } from '@/utils/statsControl';
import { logError } from '@/utils/errorHandler';
const apiServer = Config.apiServer;

type Props = {
  messages: AdminMessages;
  locale: LocaleCodeType;
};

export async function fetchUsers(jwt: string) {
  const fetchOptions = {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${jwt}`,
    },
  };

  const url = `${apiServer}/users`;

  const response = await fetch(url, fetchOptions);
  if (!response.ok) {
    throw new Error(`HTTP error! Status: ${response.status}`);
  }
  const data = await response.json();
  return data;
}

async function createUser(jwt: string, newUser: NewUser): Promise<{ user?: UserType; error?: string; status: number }> {
  const response = await fetch(`${apiServer}/users`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` },
    body: JSON.stringify(newUser),
  });
  const data = await response.json().catch(() => ({}));
  return { ...data, status: response.status };
}

async function setUserActive(
  jwt: string,
  userId: number,
  active: boolean
): Promise<{ user?: UserType; error?: string; status: number }> {
  const response = await fetch(`${apiServer}/users/${userId}/active`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` },
    body: JSON.stringify({ active }),
  });
  const data = await response.json().catch(() => ({}));
  return { ...data, status: response.status };
}

async function setAccessUntil(jwt: string, userId: number, accessUntil: string): Promise<{ user?: UserType }> {
  const response = await fetch(`${apiServer}/users/${userId}/access-until`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` },
    body: JSON.stringify({ accessUntil }),
  });
  return response.json().catch(() => ({}));
}

export default function AdminPage({ messages, locale }: Props) {
  const router = useRouter();
  const tokenContext = useContext(TokenContext);
  const [users, setUsers] = useState<UserType[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const [myself, setMyself] = useState<UserType | null>(null);

  // Quit confirm dialog
  const [isConfirmDialogOpen, setIsConfirmDialogOpen] = useState(false);
  const closeConfirmDialog = () => {
    setIsConfirmDialogOpen(false);
  };

  useEffect(() => {
    async function fetchDataEffect() {
      if (!tokenContext.isAdmin()) {
        return;
      }

      try {
        const data = await fetchUsers(tokenContext.token.access_token);
        setUsers(data);
        setIsLoaded(true);

        if (tokenContext.token.user) {
          setMyself(tokenContext.token.user);
        }
      } catch (error: unknown) {
        logError('Error fetching users:', error);
      }
    }

    fetchDataEffect();
  }, [tokenContext]);

  const [lastSignIns, setLastSignIns] = useState<Map<number, LastSignIn>>();
  useEffect(() => {
    if (!tokenContext.isAdmin()) return;
    fetchLastSignIns(tokenContext.token.access_token).then(setLastSignIns, (error: unknown) =>
      logError('Error fetching last sign-ins', error)
    );
  }, [tokenContext]);

  const handleChangeRole = async (userEdit: UserType, role: number) => {
    if (!tokenContext.isAdmin()) {
      console.error('you are not admin');
      return;
    }

    if (userEdit.id) {
      let data;
      try {
        data = await updateUserRole(tokenContext.token.access_token, userEdit.id, role);
      } catch (error: unknown) {
        logError('Failed to change role', error);
        addToast({ title: 'Error', color: 'danger', description: messages.actionFailed });
        return;
      }
      if (data.user) {
        addToast({
          title: 'Success',
          color: 'success',
          description: messages.roleChanged,
        });
        setUsers((prevUsers) => {
          return prevUsers.map((user) => {
            if (user.id === userEdit.id) {
              return { ...user, role: role };
            }
            return user;
          });
        });
      }
    }
  };

  const onQuitConfirm = async () => {
    if (myself && myself.id) {
      const userRoleIndex = roles.findIndex((entry) => entry.uid === 'user');
      // A failure here is almost always the server refusing to drop the last admin (400): shown as `atLeast` below.
      const data = await updateUserRole(tokenContext.token.access_token, myself.id, userRoleIndex).catch(
        (error: unknown) => {
          logError('Failed to give up admin role', error);
          return null;
        }
      );

      if (data && data.user) {
        addToast({
          title: 'Success',
          color: 'success',
          description: messages.lostAdminAuth,
        });
        router.push(`/`, { locale: locale });
      } else {
        setIsConfirmDialogOpen(false);
        addToast({
          title: 'Error',
          color: 'danger',
          description: messages.atLeast,
        });
      }
    }
  };

  // Reset password dialog state
  const [isResetDialogOpen, setIsResetDialogOpen] = useState(false);
  const [resetTarget, setResetTarget] = useState<UserType | null>(null);

  const openResetDialog = (user: UserType) => {
    setResetTarget(user);
    setIsResetDialogOpen(true);
  };

  const onReset = async (newPassword: string) => {
    setIsResetDialogOpen(false);
    if (!resetTarget || !resetTarget.id) return;

    try {
      await adminResetPassword(tokenContext.token.access_token, resetTarget.id, newPassword);
      addToast({ title: 'Success', color: 'success', description: messages.passwordReset });
      setResetTarget(null);
    } catch (error: unknown) {
      logError('Failed to reset password', error);
      addToast({ title: 'Error', color: 'danger', description: messages.actionFailed });
    }
  };

  const [text, setText] = useState('');
  const [tab, setTab] = useState('all');
  // no number until the list is there: 0 administrators would be false
  const countOf = (test: (user: UserType) => boolean) => (isLoaded ? users.filter(test).length : '-');
  const roleCards = [
    { label: messages.administrators, icon: <Shield size={20} /> },
    { label: messages.users, icon: <User size={20} /> },
    { label: messages.auditors, icon: <ClipboardCheck size={20} /> },
  ].map((card, role) => ({ ...card, count: countOf((user) => user.role === role) }));

  // Add user dialog state
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);

  const onAdd = async (newUser: NewUser) => {
    try {
      const data = await createUser(tokenContext.token.access_token, newUser);
      if (data.user) {
        const created = data.user;
        setUsers((prev) => [...prev, created]);
        setIsAddDialogOpen(false);
        // or a filter could hide the new user, as if nothing had happened
        setText('');
        setTab('all');
        addToast({ title: 'Success', color: 'success', description: messages.userAdded });
        return undefined;
      }
      return data.status === 409 ? messages.userExists : messages.actionFailed;
    } catch (error: unknown) {
      logError('Failed to add user', error);
      return messages.actionFailed;
    }
  };

  const handleSetActive = async (user: UserType, active: boolean) => {
    if (!user.id) return;
    try {
      const data = await setUserActive(tokenContext.token.access_token, user.id, active);
      if (data.user) {
        setUsers((prev) => prev.map((u) => (u.id === user.id ? { ...u, isActive: active } : u)));
        addToast({
          title: 'Success',
          color: 'success',
          description: active ? messages.userReactivated : messages.userDeactivated,
        });
      } else {
        addToast({ title: 'Error', color: 'danger', description: messages.actionFailed });
      }
    } catch (error: unknown) {
      logError('Failed to change active state', error);
      addToast({ title: 'Error', color: 'danger', description: messages.actionFailed });
    }
  };

  // The auditor whose end date is being changed
  const [endDateTarget, setEndDateTarget] = useState<UserType | null>(null);

  const onSaveEndDate = async (accessUntil: string) => {
    const id = endDateTarget?.id;
    setEndDateTarget(null);
    if (!id) return;
    try {
      const data = await setAccessUntil(tokenContext.token.access_token, id, accessUntil);
      if (!data.user) throw new Error('the server refused the date');
      setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, accessUntil } : u)));
      addToast({ title: 'Success', color: 'success', description: messages.endDateChanged });
    } catch (error: unknown) {
      logError('Failed to change the end date', error);
      addToast({ title: 'Error', color: 'danger', description: messages.actionFailed });
    }
  };

  // anyone else gets the empty page, as on the audit log; the server refuses them anyway
  if (!tokenContext.isAdmin()) return null;

  return (
    <>
      <div className="mx-auto w-full max-w-6xl grow px-6 pt-6 pb-10">
        <PageHeader
          title={messages.userManagement}
          actions={
            <>
              <Button as={Link} href="/admin/audit" size="sm" variant="bordered" startContent={<History size={16} />}>
                {messages.auditLog}
              </Button>
              <Button
                color="primary"
                size="sm"
                startContent={<Plus size={16} />}
                onPress={() => setIsAddDialogOpen(true)}
              >
                {messages.addUser}
              </Button>
            </>
          }
        />

        <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard icon={<Users size={20} />} label={messages.all} value={countOf(() => true)} />
          {roleCards.map(({ label, icon, count }) => (
            <StatCard key={label} icon={icon} label={label} value={count} />
          ))}
        </div>

        <div className="mb-4 flex flex-wrap items-center gap-3">
          <Input
            size="sm"
            className="w-full sm:w-64"
            aria-label={messages.searchUsers}
            placeholder={messages.searchUsers}
            startContent={<Search size={14} />}
            value={text}
            onValueChange={setText}
            isClearable
            onClear={() => setText('')}
          />
          <Tabs
            size="sm"
            classNames={tabsLook}
            className="max-w-full sm:ms-auto"
            aria-label={messages.role}
            selectedKey={tab}
            onSelectionChange={(key) => setTab(String(key))}
          >
            {[
              <Tab key="all" title={`${messages.all} (${countOf(() => true)})`} />,
              ...roleCards.map(({ label, count }, role) => <Tab key={role} title={`${label} (${count})`} />),
            ]}
          </Tabs>
        </div>

        <UsersTable
          users={filterUsers(users, text, tab === 'all' ? null : Number(tab))}
          lastSignIns={lastSignIns}
          myself={myself}
          onChangeRole={handleChangeRole}
          openResetDialog={openResetDialog}
          onSetActive={handleSetActive}
          onChangeEndDate={setEndDateTarget}
          messages={messages}
        />
        <Button
          className="mt-4 text-danger-600"
          color="danger"
          variant="bordered"
          onPress={() => setIsConfirmDialogOpen(true)}
        >
          {messages.quitAdmin}
        </Button>
      </div>

      <DeleteConfirmDialog
        isOpen={isConfirmDialogOpen}
        onCancel={closeConfirmDialog}
        onConfirm={onQuitConfirm}
        closeText={messages.close}
        confirmText={messages.quitConfirm}
        deleteText={messages.quit}
      />

      <AddUserDialog
        isOpen={isAddDialogOpen}
        onCancel={() => setIsAddDialogOpen(false)}
        onAdd={onAdd}
        messages={messages}
      />

      {endDateTarget && (
        <AccessUntilDialog
          accessUntil={endDateTarget.accessUntil ?? ''}
          onCancel={() => setEndDateTarget(null)}
          onSave={onSaveEndDate}
          messages={messages}
        />
      )}

      <PasswordResetDialog
        isOpen={isResetDialogOpen}
        onCancel={() => setIsResetDialogOpen(false)}
        onReset={onReset}
        messages={messages}
      />
    </>
  );
}
