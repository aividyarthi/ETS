import { useContext, useEffect, useRef, useState } from 'react';
import {
  Button,
  Chip,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Select,
  SelectItem,
  Table,
  TableBody,
  TableCell,
  TableColumn,
  TableHeader,
  TableRow,
  addToast,
} from '@heroui/react';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import DeleteConfirmDialog from '@/components/DeleteConfirmDialog';
import SectionCard from '@/components/SectionCard';
import { tableLook } from '@/components/tableLook';
import { TokenContext } from '@/utils/TokenProvider';
import { connectCommand, createApiKey, fetchApiKeys, revokeApiKey, type ApiKeyType } from '@/utils/apiKeysControl';

dayjs.extend(relativeTime);

export type AssistantKeysMessages = {
  title: string;
  description: string;
  name: string;
  key: string;
  lastUsed: string;
  expires: string;
  active: string;
  expired: string;
  status: string;
  never: string;
  noKeys: string;
  loadFailed: string;
  newKey: string;
  lastsFor: string;
  days30: string;
  days90: string;
  days365: string;
  create: string;
  keyCreated: string;
  showOnce: string;
  command: string;
  replaceHint: string;
  copy: string;
  copied: string;
  copyFailed: string;
  done: string;
  revoke: string;
  revokeTitle: string;
  revokeConfirm: string;
  revoked: string;
  close: string;
  actionFailed: string;
};

type Props = { messages: AssistantKeysMessages };

export default function AssistantKeys({ messages }: Props) {
  const jwt = useContext(TokenContext).token.access_token;
  const [keys, setKeys] = useState<ApiKeyType[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  // counts changes: each one loads the list again, whatever its outcome, and drops the answer of an older load
  const [changed, setChanged] = useState(0);
  const [isCreating, setIsCreating] = useState(false);
  const [revoking, setRevoking] = useState<ApiKeyType | null>(null);

  // apiKeysControl has already logged the error
  const failed = () => addToast({ title: 'Error', color: 'danger', description: messages.actionFailed });

  // again with a new token: changing the password ends every key
  useEffect(() => {
    let current = true;
    const show = (list: ApiKeyType[], result: 'ready' | 'failed') => {
      if (!current) return;
      setKeys(list);
      setStatus(result);
    };
    fetchApiKeys(jwt).then(
      (list) => show(list, 'ready'),
      () => show([], 'failed')
    );
    return () => {
      current = false;
    };
  }, [jwt, changed]);

  const reload = () => setChanged((n) => n + 1);

  const revoke = async (id: number) => {
    setRevoking(null);
    try {
      await revokeApiKey(jwt, id);
      addToast({ title: 'Success', color: 'success', description: messages.revoked });
    } catch {
      failed();
    }
    reload();
  };

  return (
    <SectionCard id="assistant-keys" title={messages.title} className="scroll-mt-20">
      <p className="text-sm text-default-500">{messages.description}</p>
      <Table aria-label={messages.title} classNames={tableLook}>
        <TableHeader>
          <TableColumn>{messages.name}</TableColumn>
          <TableColumn>{messages.key}</TableColumn>
          <TableColumn>{messages.lastUsed}</TableColumn>
          <TableColumn>{messages.expires}</TableColumn>
          <TableColumn>{messages.status}</TableColumn>
          <TableColumn hideHeader>{messages.revoke}</TableColumn>
        </TableHeader>
        <TableBody
          emptyContent={{ loading: ' ', ready: messages.noKeys, failed: messages.loadFailed }[status]}
          items={keys}
        >
          {(key) => (
            <TableRow key={key.id}>
              <TableCell className="break-all">{key.name}</TableCell>
              <TableCell className="font-mono text-xs whitespace-nowrap">{key.prefix}…</TableCell>
              <TableCell>{key.lastUsedAt ? dayjs(key.lastUsedAt).fromNow() : messages.never}</TableCell>
              <TableCell className="whitespace-nowrap">{dayjs(key.expiresAt).format('D MMM YYYY')}</TableCell>
              <TableCell>
                {dayjs(key.expiresAt).isBefore(dayjs()) ? (
                  <Chip size="sm" variant="flat" color="danger" className="text-danger-700 dark:text-danger-600">
                    {messages.expired}
                  </Chip>
                ) : (
                  <Chip size="sm" variant="flat" color="success">
                    {messages.active}
                  </Chip>
                )}
              </TableCell>
              <TableCell>
                <Button
                  size="sm"
                  variant="light"
                  color="danger"
                  className="text-danger-600"
                  aria-label={`${messages.revoke} ${key.name}`}
                  onPress={() => setRevoking(key)}
                >
                  {messages.revoke}
                </Button>
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
      <Button size="sm" className="self-end" color="primary" onPress={() => setIsCreating(true)}>
        {messages.newKey}
      </Button>

      {isCreating && (
        <NewKeyDialog
          jwt={jwt}
          onChanged={reload}
          onFailed={failed}
          onClose={() => setIsCreating(false)}
          messages={messages}
        />
      )}
      <DeleteConfirmDialog
        isOpen={revoking !== null}
        onCancel={() => setRevoking(null)}
        onConfirm={() => revoking && revoke(revoking.id)}
        title={messages.revokeTitle.replace('{name}', () => revoking?.name ?? '')}
        closeText={messages.close}
        confirmText={messages.revokeConfirm}
        deleteText={messages.revoke}
      />
    </SectionCard>
  );
}

type DialogProps = {
  jwt: string;
  /** After every attempt: a failed answer can still have made the key. */
  onChanged: () => void;
  onFailed: () => void;
  onClose: () => void;
  messages: AssistantKeysMessages;
};

/** Asks for a name, then shows the key once. Mounted per key, so nothing of the last one is left. */
function NewKeyDialog({ jwt, onChanged, onFailed, onClose, messages }: DialogProps) {
  const [name, setName] = useState('');
  const [days, setDays] = useState('90');
  const [isSaving, setIsSaving] = useState(false);
  const [command, setCommand] = useState('');
  const copyRef = useRef<HTMLButtonElement>(null);

  // the button that had the focus is gone
  useEffect(() => {
    if (command) copyRef.current?.focus();
  }, [command]);

  const create = async () => {
    setIsSaving(true);
    try {
      const { key } = await createApiKey(jwt, name.trim(), Number(days));
      setCommand(connectCommand(key));
    } catch {
      onFailed();
    } finally {
      setIsSaving(false);
      onChanged();
    }
  };

  const copy = async () => {
    try {
      // missing on a plain-HTTP address other than localhost
      await navigator.clipboard.writeText(command);
      addToast({ title: 'Success', color: 'success', description: messages.copied });
    } catch {
      addToast({ title: 'Warning', color: 'warning', description: messages.copyFailed });
    }
  };

  return (
    // a click outside or Esc would lose the key, and so would closing before it has arrived
    <Modal
      isOpen
      size="2xl"
      onOpenChange={() => !isSaving && onClose()}
      isDismissable={false}
      isKeyboardDismissDisabled={isSaving || !!command}
    >
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1">{command ? messages.keyCreated : messages.newKey}</ModalHeader>
        {command ? (
          <>
            <ModalBody>
              <p>{messages.showOnce}</p>
              <p className="text-sm text-default-500">{messages.command}</p>
              <pre
                data-testid="connect-command"
                className="rounded-medium bg-default-100 p-3 text-xs whitespace-pre-wrap break-all select-all"
              >
                {command}
              </pre>
              <p className="text-sm text-default-500">{messages.replaceHint}</p>
            </ModalBody>
            <ModalFooter>
              <Button variant="light" onPress={onClose}>
                {messages.done}
              </Button>
              <Button ref={copyRef} color="primary" onPress={copy}>
                {messages.copy}
              </Button>
            </ModalFooter>
          </>
        ) : (
          <>
            <ModalBody>
              <Input
                size="sm"
                autoFocus
                label={messages.name}
                placeholder="Claude Code"
                maxLength={100}
                value={name}
                onValueChange={setName}
              />
              <Select
                size="sm"
                label={messages.lastsFor}
                selectedKeys={[days]}
                disallowEmptySelection
                onChange={(e) => setDays(e.target.value)}
              >
                <SelectItem key="30">{messages.days30}</SelectItem>
                <SelectItem key="90">{messages.days90}</SelectItem>
                <SelectItem key="365">{messages.days365}</SelectItem>
              </Select>
            </ModalBody>
            <ModalFooter>
              <Button variant="light" onPress={onClose} isDisabled={isSaving}>
                {messages.close}
              </Button>
              <Button color="primary" onPress={create} isLoading={isSaving} isDisabled={!name.trim()}>
                {messages.create}
              </Button>
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
  );
}
