'use client';
import { useState, useEffect, useContext } from 'react';
import { addToast, Button } from '@heroui/react';
import { Plus } from 'lucide-react';
import MembersTable from './MembersTable';
import AddMemberDialog from './AddMemberDialog';
import { fetchProjectMembers, addMember, deleteMember, updateMember } from './membersControl';
import { MemberType, UserType } from '@/types/user';
import { MembersMessages } from '@/types/member';
import { TokenContext } from '@/utils/TokenProvider';
import DeleteConfirmDialog from '@/components/DeleteConfirmDialog';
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

  return (
    <div className="container mx-auto max-w-3xl pt-6 px-6 grow">
      <div className="w-full p-3 flex items-center justify-between">
        <h3 className="font-bold">{messages.memberManagement}</h3>
        <Button
          startContent={<Plus size={16} />}
          size="sm"
          color="primary"
          isDisabled={!context.isProjectManager(Number(projectId))}
          onPress={() => setIsDialogOpen(true)}
        >
          {messages.addMember}
        </Button>
      </div>

      <MembersTable
        members={members}
        isDisabled={!context.isProjectManager(Number(projectId))}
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
