'use client';
import { useContext, useEffect, useState } from 'react';
import { Select, SelectItem } from '@heroui/react';
import { fetchFolders } from '../../foldersControl';
import { FolderType } from '@/types/folder';
import { TokenContext } from '@/utils/TokenProvider';
import { logError } from '@/utils/errorHandler';

type Props = {
  projectId: string;
  label: string;
  value: number | undefined;
  onChange: (folderId: number | undefined) => void;
  className?: string;
};

/** A project's folders by path (`Login › Password reset`), sorted. */
export default function FolderSelect({ projectId, label, value, onChange, className }: Props) {
  const context = useContext(TokenContext);
  const [options, setOptions] = useState<{ id: number; path: string }[]>([]);

  useEffect(() => {
    if (!context.isSignedIn()) return;
    fetchFolders(context.token.access_token, Number(projectId))
      .then((folders: FolderType[]) => {
        const byId = new Map(folders.map((f) => [f.id, f]));
        const path = (f: FolderType, seen = new Set<number>()): string => {
          const parent = f.parentFolderId ? byId.get(f.parentFolderId) : undefined;
          if (!parent || seen.has(f.id)) return f.name;
          return `${path(parent, seen.add(f.id))} › ${f.name}`;
        };
        setOptions(folders.map((f) => ({ id: f.id, path: path(f) })).sort((a, b) => a.path.localeCompare(b.path)));
      })
      .catch((error: unknown) => logError('Error fetching folders', error));
  }, [context, projectId]);

  return (
    <Select
      size="sm"
      label={label}
      className={className}
      selectedKeys={value ? [String(value)] : []}
      onSelectionChange={(keys) => {
        const key = Array.from(keys)[0];
        onChange(key === undefined ? undefined : Number(key));
      }}
    >
      {options.map((o) => (
        <SelectItem key={String(o.id)}>{o.path}</SelectItem>
      ))}
    </Select>
  );
}
