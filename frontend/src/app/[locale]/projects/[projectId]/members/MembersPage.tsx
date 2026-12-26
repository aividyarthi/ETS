'use client';
import { useState, useEffect, useContext } from 'react';
import { addToast, Button, Input, Tab, Tabs } from '@heroui/react';
import { Plus, Search } from 'lucide-react';
import { useCrumbs } from '../ProjectKeyProvider';
import { filterMembers, roleCounts } from './filterMembers';
import MembersTable from './MembersTable';
import AddMemberDialog from './AddMemberDialog';
import { fetchProjectMembers, addMember, deleteMember, updateMember } from './membersControl';
import { MemberType, UserType } from '@/types/user';
import { MembersMessages } from '@/types/member';
import { TokenContext } from '@/utils/TokenProvider';
import DeleteConfirmDialog from '@/components/DeleteConfirmDialog';
import PageHeader from '@/components/PageHeader';
import { tabsLook } from '@/components/tableLook';
import type { LastSignIn } from '@/types/stats';
import { fetchLastSignIns } from '@/utils/statsControl';
import { logError } from '@/utils/errorHandler';

type Props = {
  projectId: string;
  messages: MembersMessages;
};

export default function MembersPage({ projectId, messages }: Props) {
  const context = useContext(TokenContext);
  const [members, setMembers] = useState<MemberType[]>([]);
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  useEffect(() => {
    async function fetchDataEffect() {
      if (!context.isSignedIn()) {
        return;
      }

      try {
        const data = await fetchProjectMembers(context.token.access_token, projectId);
        setMembers(data);
      } catch (error: unknown) {
        logError('Error fetching members:', error);
      }
    }

    fetchDataEffect();
  }, [context, projectId]);

  const canManage = context.isProjectManager(Number(projectId));
  const [lastSignIns, setLastSignIns] = useState<Map<number, LastSignIn>>();
  useEffect(() => {
    if (!canManage) return;
    let isStale = false;
    // someone just added is not in the old answer, and would read as "never signed in"
    setLastSignIns(undefined);
    fetchLastSignIns(context.token.access_token, Number(projectId)).then(
      (answer) => !isStale && setLastSignIns(answer),
      (error: unknown) => logError('Error fetching last sign-ins', error)
    );
    return () => {
      isStale = true;
    };
  }, [context, projectId, canManage, members.length]);

  const showActionFailed = (what: string, error: unknown) => {
    logError(what, error);
    addToast({ title: 'Error', color: 'danger', description: context.toastMessages.actionFailed });
  };

  const handleAddMember = async (userAdded: UserType) => {
    if (userAdded.id) {
      try {
        const newMember = await addMember(context.token.access_token, userAdded.id, Number(projectId));
        newMember.User = userAdded;
        const updateMembers = [...members];
        updateMembers.push(newMember);
        setMembers(updateMembers);
        addToast({
          title: 'Success',
          color: 'success',
          description: messages.memberAdded,
        });
      } catch (error: unknown) {
        showActionFailed('Error adding member', error);
      }
    }

    setIsDialogOpen(false);
  };

  // delete confirm dialog
  const [isDeleteConfirmDialogOpen, setIsDeleteConfirmDialogOpen] = useState(false);
  const [deleteMemberId, setDeleteMemberId] = useState<number | null>(null);
  const closeDeleteConfirmDialog = () => {
    setIsDeleteConfirmDialogOpen(false);
    setDeleteMemberId(null);
  };

  const onDeleteClick = (memberId: number) => {
    setDeleteMemberId(memberId);
    setIsDeleteConfirmDialogOpen(true);
  };

  const onConfirm = async () => {
    if (deleteMemberId) {
      closeDeleteConfirmDialog();
      try {
        await deleteMember(context.token.access_token, deleteMemberId, Number(projectId));
        setMembers(members.filter((member) => member.User.id !== deleteMemberId));
        addToast({
          title: 'Success',
          color: 'success',
          description: messages.memberDeleted,
        });
      } catch (error: unknown) {
        showActionFailed('Error deleting member', error);
      }
    }
  };

  const handleChangeRole = async (userEdit: UserType, role: number) => {
    if (userEdit.id) {
      try {
        await updateMember(context.token.access_token, userEdit.id, Number(projectId), role);
      } catch (error: unknown) {
        showActionFailed('Error changing member role', error);
        return;
      }
      addToast({
        title: 'Success',
        color: 'success',
        description: messages.roleChanged,
      });
      setMembers((prevMembers) => {
        return prevMembers.map((member) => {
          if (member.User.id === userEdit.id) {
            return { ...member, role: role };
          }
          return member;
        });
      });
    }
  };

  const crumbs = useCrumbs({ label: messages.memberManagement });
  const [text, setText] = useState('');
  const [tab, setTab] = useState('all');
  const counts = roleCounts(members);

  return (
    <div className="mx-auto w-full max-w-5xl grow px-6 pt-6 pb-10">
      <PageHeader
        title={messages.memberManagement}
        crumbs={crumbs}
        actions={
          <Button
            startContent={<Plus size={16} />}
            size="sm"
            color="primary"
            isDisabled={!canManage}
            onPress={() => setIsDialogOpen(true)}
          >
            {messages.addMember}
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Input
          size="sm"
          className="w-full sm:w-64"
          aria-label={messages.searchMembers}
          placeholder={messages.searchMembers}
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
          <Tab key="all" title={`${messages.all} (${members.length})`} />
          <Tab key="0" title={`${messages.managers} (${counts[0]})`} />
          <Tab key="1" title={`${messages.developers} (${counts[1]})`} />
          <Tab key="2" title={`${messages.reporters} (${counts[2]})`} />
        </Tabs>
      </div>

      <MembersTable
        members={filterMembers(members, text, tab === 'all' ? null : Number(tab))}
        isDisabled={!canManage}
        lastSignIns={lastSignIns}
        onChangeRole={handleChangeRole}
        onDeleteMember={onDeleteClick}
        messages={messages}
      />

      <AddMemberDialog
        isOpen={isDialogOpen}
        projectId={projectId}
        onCancel={() => setIsDialogOpen(false)}
        onAddMember={handleAddMember}
        messages={messages}
      />

      <DeleteConfirmDialog
        isOpen={isDeleteConfirmDialogOpen}
        onCancel={closeDeleteConfirmDialog}
        onConfirm={onConfirm}
        closeText={messages.close}
        confirmText={messages.areYouSure}
        deleteText={messages.delete}
      />
    </div>
  );
}
