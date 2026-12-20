import { FolderType, TreeNodeData } from '@/types/folder';

export function buildFolderTree(folders: FolderType[]): TreeNodeData[] {
  const folderMap = new Map<number, TreeNodeData>();

  folders.forEach((folder) => {
    folderMap.set(folder.id, {
      id: folder.id.toString(),
      name: folder.name,
      detail: folder.detail,
      parentFolderId: folder.parentFolderId,
      projectId: folder.projectId,
      folderData: folder,
      caseCount: 0,
      children: [],
    });
  });

  const tree: TreeNodeData[] = [];

  folders.forEach((folder) => {
    const currentNode = folderMap.get(folder.id);

    if (!currentNode) return;

    if (folder.parentFolderId === null) {
      tree.push(currentNode);
    } else {
      const parent = folderMap.get(folder.parentFolderId);
      if (parent && parent.children) {
        parent.children.push(currentNode);
      }
    }
  });

  // subtree totals; `seen` guards against a parentFolderId cycle
  const seen = new Set<TreeNodeData>();
  const total = (node: TreeNodeData): number => {
    if (seen.has(node)) return 0;
    seen.add(node);
    node.caseCount = (node.folderData.caseCount ?? 0) + (node.children ?? []).reduce((sum, c) => sum + total(c), 0);
    return node.caseCount;
  };
  tree.forEach(total);

  return tree;
}
