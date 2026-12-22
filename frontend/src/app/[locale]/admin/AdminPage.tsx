'use client';
import { useState, useEffect, useContext } from 'react';
import { Button, addToast } from '@heroui/react';
import UsersTable from './UsersTable';
import PasswordResetDialog from './PasswordResetDialog';
import AddUserDialog, { type NewUser } from './AddUserDialog';
import AccessUntilDialog from './AccessUntilDialog';
import DeleteConfirmDialog from '@/components/DeleteConfirmDialog';
import { UserType, AdminMessages } from '@/types/user';
import { TokenContext } from '@/utils/TokenProvider';
import { Link, useRouter } from '@/src/i18n/routing';
import Config from '@/config/config';
import { LocaleCodeType } from '@/types/locale';
import { updateUserRole, adminResetPassword } from '@/utils/usersControl';
import { roles } from '@/config/selection';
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

        if (tokenContext.token.user) {
          setMyself(tokenContext.token.user);
        }
      } catch (error: unknown) {
        logError('Error fetching users:', error);
      }
    }

    fetchDataEffect();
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

  // Add user dialog state
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);

  const onAdd = async (newUser: NewUser) => {
    try {
      const data = await createUser(tokenContext.token.access_token, newUser);
      if (data.user) {
        const created = data.user;
        setUsers((prev) => [...prev, created]);
        setIsAddDialogOpen(false);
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

  return (
    <>
      <div className="container mx-auto max-w-3xl pt-16 px-6 grow">
        <div className="w-full p-3 flex items-center justify-between">
          <h3 className="font-bold">{messages.userManagement}</h3>
          <div className="flex gap-2">
            <Button as={Link} href="/admin/audit" size="sm" variant="bordered">
              {messages.auditLog}
            </Button>
            <Button color="primary" size="sm" onPress={() => setIsAddDialogOpen(true)}>
              {messages.addUser}
            </Button>
          </div>
        </div>

        <UsersTable
          users={users}
          myself={myself}
          onChangeRole={handleChangeRole}
          openResetDialog={openResetDialog}
          onSetActive={handleSetActive}
          onChangeEndDate={setEndDateTarget}
          messages={messages}
        />
        <Button className="mt-4" color="danger" variant="bordered" onPress={() => setIsConfirmDialogOpen(true)}>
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
