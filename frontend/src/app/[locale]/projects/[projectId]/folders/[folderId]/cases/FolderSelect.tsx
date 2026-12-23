'use client';
import { useContext, useMemo } from 'react';
import { Select, SelectItem } from '@heroui/react';
import { FoldersContext } from '../../FoldersProvider';
import { FolderType } from '@/types/folder';

type Props = {
  label: string;
  value: number | undefined;
  onChange: (folderId: number | undefined) => void;
  className?: string;
};

/** A project's folders by path (`Login › Password reset`), sorted. */
export default function FolderSelect({ label, value, onChange, className }: Props) {
  const { folders } = useContext(FoldersContext);
  const options = useMemo(() => {
    const byId = new Map(folders.map((f) => [f.id, f]));
    const path = (f: FolderType, seen = new Set<number>()): string => {
      const parent = f.parentFolderId ? byId.get(f.parentFolderId) : undefined;
      if (!parent || seen.has(f.id)) return f.name;
      return `${path(parent, seen.add(f.id))} › ${f.name}`;
    };
    return folders.map((f) => ({ id: f.id, path: path(f) })).sort((a, b) => a.path.localeCompare(b.path));
  }, [folders]);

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
