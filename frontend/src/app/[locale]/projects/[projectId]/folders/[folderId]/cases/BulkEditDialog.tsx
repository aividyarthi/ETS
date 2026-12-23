'use client';
import { useContext, useEffect, useState } from 'react';
import {
  addToast,
  Button,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Select,
  SelectItem,
} from '@heroui/react';
import { fetchProjectMembersForRun } from '../../../runs/runsControl';
import { commonValue, MULTIPLE } from './bulkFields';
import { automationStatus, priorities, templates, testTypes } from '@/config/selection';
import { CasesMessages, CaseTableRowType } from '@/types/case';
import { MemberType } from '@/types/user';
import { PriorityMessages } from '@/types/priority';
import { TestTypeMessages } from '@/types/testType';
import { bulkEditCases, BulkChanges, BulkDiff } from '@/utils/caseControl';
import { fetchTags } from '@/utils/tagsControls';
import { TokenContext } from '@/utils/TokenProvider';
import { logError } from '@/utils/errorHandler';

type Props = {
  isOpen: boolean;
  projectId: string;
  caseIds: number[];
  /** The selected rows the table shows, for the values they share. */
  rows: CaseTableRowType[];
  onClose: () => void;
  onDone: () => void;
  messages: CasesMessages;
  priorityMessages: PriorityMessages;
  testTypeMessages: TestTypeMessages;
};

type FieldKey = 'ownerUserId' | 'priority' | 'type' | 'automationStatus' | 'template';
type Option = { key: string; label: string };

// select keys: an index or user id as a string, 'none' for no owner
const toKey = (v: unknown) => (v === null || v === undefined ? 'none' : String(v));
const fromKey = (k: string) => (k === 'none' ? null : Number(k));

export default function BulkEditDialog({
  isOpen,
  projectId,
  caseIds,
  rows,
  onClose,
  onDone,
  messages,
  priorityMessages,
  testTypeMessages,
}: Props) {
  const context = useContext(TokenContext);
  const [changes, setChanges] = useState<BulkChanges>({});
  const [preview, setPreview] = useState<BulkDiff[] | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [people, setPeople] = useState<Option[]>([]);
  const [tags, setTags] = useState<Option[]>([]);

  useEffect(() => {
    if (!isOpen || !context.isSignedIn()) return;
    setChanges({});
    setPreview(null);
    const jwt = context.token.access_token;
    const load = async () => {
      try {
        const members: MemberType[] = await fetchProjectMembersForRun(jwt, projectId);
        setPeople(members.filter((m) => m.User?.id).map((m) => ({ key: String(m.User.id), label: m.User.username })));
        const projectTags: { id: number; name: string }[] = await fetchTags(jwt, projectId);
        setTags(projectTags.map((t) => ({ key: String(t.id), label: t.name })));
      } catch (error: unknown) {
        logError('Error loading bulk edit options', error);
      }
    };
    load();
  }, [isOpen, context, projectId]);

  const automationLabels = [
    messages.automated,
    messages.automationNotRequired,
    messages.cannotBeAutomated,
    messages.obsolete,
  ];
  // current owners who are not members (admins) stay pickable
  const owners = [...people];
  for (const r of rows) {
    if (r.owner && !owners.some((p) => p.key === String(r.owner?.id)))
      owners.push({ key: String(r.owner.id), label: r.owner.username });
  }
  const fields: { key: FieldKey; label: string; options: Option[] }[] = [
    { key: 'ownerUserId', label: messages.owner, options: [{ key: 'none', label: messages.noOwner }, ...owners] },
    {
      key: 'priority',
      label: messages.priority,
      options: priorities.map((p, i) => ({ key: String(i), label: priorityMessages[p.uid] })),
    },
    {
      key: 'type',
      label: messages.type,
      options: testTypes.map((t, i) => ({ key: String(i), label: testTypeMessages[t.uid] })),
    },
    {
      key: 'automationStatus',
      label: messages.automationStatus,
      options: automationStatus.map((_, i) => ({ key: String(i), label: automationLabels[i] })),
    },
    {
      key: 'template',
      label: messages.template,
      options: templates.map((t, i) => ({ key: String(i), label: messages[t.uid] })),
    },
  ];
  const fieldLabels: Record<string, string> = Object.fromEntries(fields.map((f) => [f.key, f.label]));
  fieldLabels.tags = messages.tags;

  const valueLabel = (field: string, value: unknown) => {
    if (field === 'tags')
      return (
        (value as number[]).map((id) => tags.find((t) => t.key === String(id))?.label ?? `#${id}`).join(', ') || '-'
      );
    return fields.find((f) => f.key === field)?.options.find((o) => o.key === toKey(value))?.label ?? String(value);
  };

  const run = async (dryRun: boolean) => {
    setIsBusy(true);
    try {
      const { diffs } = await bulkEditCases(context.token.access_token, Number(projectId), caseIds, changes, dryRun);
      if (dryRun) setPreview(diffs);
      else {
        addToast({ title: 'Success', color: 'success', description: messages.casesUpdated });
        onDone();
        onClose();
      }
    } catch (error: unknown) {
      logError('Error editing cases', error);
      addToast({ title: 'Error', color: 'danger', description: context.toastMessages.actionFailed });
    } finally {
      setIsBusy(false);
    }
  };

  const tagSelect = (key: 'addTagIds' | 'removeTagIds', label: string) => (
    <Select
      size="sm"
      variant="bordered"
      label={label}
      selectionMode="multiple"
      listboxProps={{ escapeKeyBehavior: 'none' }} // Esc closes the list; by default it also clears the picks
      items={tags}
      selectedKeys={(changes[key] ?? []).map(String)}
      onSelectionChange={(keys) => {
        const ids = keys === 'all' ? tags.map((t) => Number(t.key)) : Array.from(keys).map(Number);
        // undefined is left out of the request body
        setChanges((prev) => ({ ...prev, [key]: ids.length > 0 ? ids : undefined }));
      }}
    >
      {(t) => <SelectItem key={t.key}>{t.label}</SelectItem>}
    </Select>
  );

  return (
    <Modal isOpen={isOpen} onOpenChange={onClose} size="2xl" scrollBehavior="inside">
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1">
          {messages.bulkEdit}
          <span className="text-sm font-normal text-default-500">
            {caseIds.length} {messages.casesSelected}
          </span>
        </ModalHeader>
        <ModalBody>
          {preview === null ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {fields.map((f) => {
                const common = commonValue(rows, (r) => (f.key === 'ownerUserId' ? (r.ownerUserId ?? null) : r[f.key]));
                const shown = f.key in changes ? changes[f.key] : common;
                return (
                  <Select
                    key={f.key}
                    size="sm"
                    variant="bordered"
                    label={f.label}
                    placeholder={messages.multipleValues}
                    items={f.options}
                    selectedKeys={shown === MULTIPLE ? [] : [toKey(shown)]}
                    onSelectionChange={(keys) => {
                      if (keys === 'all' || keys.size === 0) return;
                      const value = fromKey(String(Array.from(keys)[0]));
                      setChanges((prev) => ({ ...prev, [f.key]: value }));
                    }}
                  >
                    {(o) => <SelectItem key={o.key}>{o.label}</SelectItem>}
                  </Select>
                );
              })}
              {tagSelect('addTagIds', messages.addTags)}
              {tagSelect('removeTagIds', messages.removeTags)}
            </div>
          ) : preview.length === 0 ? (
            <p>{messages.noChanges}</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-default-500">
                  <th className="py-1 pr-3 font-medium">{messages.title}</th>
                  <th className="py-1 font-medium">{messages.changes}</th>
                </tr>
              </thead>
              <tbody>
                {preview.map((d) => (
                  <tr key={d.caseId} className="border-t dark:border-neutral-700 align-top">
                    <td className="py-1 pr-3">{d.title}</td>
                    <td className="py-1">
                      {Object.entries(d.changes).map(([field, { from, to }]) => (
                        <div key={field}>
                          {fieldLabels[field] ?? field}: {valueLabel(field, from)} → {valueLabel(field, to)}
                        </div>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </ModalBody>
        <ModalFooter>
          {preview === null ? (
            <>
              <Button variant="light" size="sm" onPress={onClose}>
                {messages.close}
              </Button>
              <Button
                color="primary"
                size="sm"
                isLoading={isBusy}
                isDisabled={Object.values(changes).every((v) => v === undefined)}
                onPress={() => run(true)}
              >
                {messages.preview}
              </Button>
            </>
          ) : (
            <>
              <Button variant="light" size="sm" onPress={() => setPreview(null)}>
                {messages.back}
              </Button>
              <Button
                color="primary"
                size="sm"
                isLoading={isBusy}
                isDisabled={preview.length === 0}
                onPress={() => run(false)}
              >
                {messages.confirm}
              </Button>
            </>
          )}
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
