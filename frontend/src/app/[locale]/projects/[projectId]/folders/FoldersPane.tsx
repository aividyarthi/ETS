'use client';
import { useState, useEffect, useContext, useMemo } from 'react';
import { Button } from '@heroui/react';
import { Layers, Plus } from 'lucide-react';
import { Tree } from 'react-arborist';
import FolderDialog from './FolderDialog';
import FolderItem from './FolderItem';
import { FoldersContext } from './FoldersProvider';
import { fetchFolders, createFolder, updateFolder, deleteFolder } from './foldersControl';
import { usePathname, useRouter } from '@/src/i18n/routing';
import { TokenContext } from '@/utils/TokenProvider';
import useGetCurrentIds from '@/utils/useGetCurrentIds';
import DeleteConfirmDialog from '@/components/DeleteConfirmDialog';
import { FolderType, FoldersMessages } from '@/types/folder';
import { logError } from '@/utils/errorHandler';
import { buildFolderTree } from '@/utils/buildFolderTree';
import { emitMoveEvent, onCasesChanged } from '@/utils/testCaseMoveEvent';
import TreeItem from '@/components/TreeItem';

type Props = {
  projectId: string;
  messages: FoldersMessages;
  locale: string;
};

export default function FoldersPane({ projectId, messages, locale }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const context = useContext(TokenContext);
  const { folders, setFolders } = useContext(FoldersContext);
  const treeData = useMemo(() => buildFolderTree(folders), [folders]);
  const projectTotal = treeData.reduce((sum, node) => sum + (node.caseCount ?? 0), 0);
  const isAllSelected = pathname.startsWith(`/projects/${projectId}/folders/all/`);
  const [selectedFolder, setSelectedFolder] = useState<FolderType | null>(null);
  const { folderId } = useGetCurrentIds();
  const [isFolderDialogOpen, setIsFolderDialogOpen] = useState(false);
  const [editingFolder, setEditingFolder] = useState<FolderType | null>(null);
  const [parentFolderId, setParentFolderId] = useState<number | null>(null);

  useEffect(() => {
    async function fetchDataEffect() {
      if (!context.isSignedIn()) {
        return;
      }
      try {
        const fetchedFolders: FolderType[] = await fetchFolders(context.token.access_token, Number(projectId));
        setFolders(fetchedFolders);

        if (buildFolderTree(fetchedFolders).length === 0) {
          return;
        }

        const selectedFolderFromUrl = fetchedFolders.find((folder) => folder.id === folderId);
        setSelectedFolder(selectedFolderFromUrl ? selectedFolderFromUrl : null);

        if (pathname === `/projects/${projectId}/folders`) {
          const smallestFolderId = Math.min(...fetchedFolders.map((folder) => folder.id));
          router.push(`/projects/${projectId}/folders/${smallestFolderId}/cases`, { locale });
        }
      } catch (error: unknown) {
        logError('Error fetching folders:', error);
      }
    }

    fetchDataEffect();
  }, [context, folderId, locale, pathname, projectId, router, setFolders]);

  // counts change when cases are created, deleted, moved or copied in the table
  useEffect(
    () =>
      onCasesChanged(async () => {
        try {
          setFolders(await fetchFolders(context.token.access_token, Number(projectId)));
        } catch (error: unknown) {
          logError('Error fetching folders:', error);
        }
      }),
    [context, projectId, setFolders]
  );

  const openDialogForCreate = (folderId: number | null = null) => {
    setParentFolderId(folderId);
    setIsFolderDialogOpen(true);
    setEditingFolder(null);
  };

  const closeDialog = () => {
    setIsFolderDialogOpen(false);
    setEditingFolder(null);
    setParentFolderId(null);
  };

  const onSubmit = async (name: string, detail: string) => {
    if (editingFolder) {
      await updateFolder(context.token.access_token, editingFolder.id, name, detail, projectId, parentFolderId);
    } else {
      await createFolder(context.token.access_token, name, detail, projectId, parentFolderId);
    }
    setFolders(await fetchFolders(context.token.access_token, Number(projectId)));
    closeDialog();
  };

  const onEditClick = (folder: FolderType) => {
    setEditingFolder(folder);
    setParentFolderId(folder.parentFolderId);
    setIsFolderDialogOpen(true);
  };

  const [isDeleteConfirmDialogOpen, setIsDeleteConfirmDialogOpen] = useState(false);
  const [deleteFolderId, setDeleteFolderId] = useState<number | null>(null);

  const closeDeleteConfirmDialog = () => {
    setIsDeleteConfirmDialogOpen(false);
    setDeleteFolderId(null);
  };

  const onDeleteClick = (deleteFolderId: number) => {
    setDeleteFolderId(deleteFolderId);
    setIsDeleteConfirmDialogOpen(true);
  };

  const onConfirm = async () => {
    if (deleteFolderId) {
      await deleteFolder(context.token.access_token, deleteFolderId);
      setFolders(await fetchFolders(context.token.access_token, Number(projectId)));
      router.push(`/projects/${projectId}/folders`, { locale });
      closeDeleteConfirmDialog();
    }
  };

  // **************************************************************************
  // move test case
  // **************************************************************************
  const handleDragOver = (e: React.DragEvent) => {
    e.stopPropagation();
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  const handleDrop = (e: React.DragEvent, dropFolderId: string) => {
    e.stopPropagation();
    const ids = JSON.parse(e.dataTransfer.getData('application/json'));
    emitMoveEvent(ids, Number(dropFolderId));
  };

  return (
    <>
      <div className="max-md:max-h-60 max-md:overflow-auto max-md:border-b md:min-h-[calc(100vh-64px)]">
        <div className="flex flex-wrap items-center justify-between gap-2 p-3">
          <h2 className="font-semibold">{messages.folders}</h2>
          <Button
            startContent={<Plus size={16} />}
            size="sm"
            variant="bordered"
            isDisabled={!context.isProjectDeveloper(Number(projectId))}
            onPress={() => openDialogForCreate()}
          >
            {messages.newFolder}
          </Button>
        </div>

        {treeData.length > 0 && (
          <TreeItem
            style={{}}
            isSelected={isAllSelected}
            onClick={() => router.push(`/projects/${projectId}/folders/all/cases`, { locale })}
            icon={<Layers size={20} className="shrink-0 text-default-500" />}
            label={messages.allTestCases}
            count={projectTotal}
            className="h-[42px]"
          />
        )}

        {treeData.length > 0 && (
          <Tree
            data={treeData}
            className="w-full"
            indent={16}
            rowHeight={42}
            overscanCount={5}
            paddingTop={20}
            paddingBottom={20}
            padding={20}
            width="100%"
            openByDefault={false}
            disableDrop={true}
            disableDrag={true}
          >
            {(props) => (
              <div onDragOver={handleDragOver} onDrop={(e) => handleDrop(e, props.node.id)}>
                <FolderItem
                  {...props}
                  projectId={projectId}
                  selectedFolder={selectedFolder}
                  locale={locale}
                  messages={messages}
                  openDialogForCreate={openDialogForCreate}
                  onEditClick={onEditClick}
                  onDeleteClick={onDeleteClick}
                />
              </div>
            )}
          </Tree>
        )}
      </div>

      <FolderDialog
        isOpen={isFolderDialogOpen}
        editingFolder={editingFolder}
        onCancel={closeDialog}
        onSubmit={onSubmit}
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
    </>
  );
}
