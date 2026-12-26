import {
  Button,
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  Input,
  Select,
  SelectItem,
} from '@heroui/react';
import { useState } from 'react';
import { isValidAccessUntil, isValidEmail, isValidPassword, todayUtc } from '../account/validate';
import { AdminMessages } from '@/types/user';
import { AUDITOR_ROLE, roles } from '@/config/selection';

export type NewUser = { email: string; username: string; role: number; password: string; accessUntil?: string };

type Props = {
  isOpen: boolean;
  onCancel: () => void;
  // resolves to an error message, or undefined on success
  onAdd: (newUser: NewUser) => Promise<string | undefined>;
  messages: AdminMessages;
};

const defaultRole = roles.findIndex((r) => r.uid === 'user');

export default function AddUserDialog({ isOpen, onCancel, onAdd, messages }: Props) {
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [role, setRole] = useState(defaultRole);
  const [accessUntil, setAccessUntil] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const clear = () => {
    setEmail('');
    setUsername('');
    setRole(defaultRole);
    setAccessUntil('');
    setPassword('');
    setConfirmPassword('');
    setErrorMessage('');
  };

  const close = () => {
    clear();
    onCancel();
  };

  const isAuditor = role === AUDITOR_ROLE;

  const submit = async () => {
    const trimmedEmail = email.trim();
    if (!isValidEmail(trimmedEmail)) {
      setErrorMessage(messages.invalidEmail);
      return;
    }
    if (isAuditor && !isValidAccessUntil(accessUntil)) {
      setErrorMessage(messages.invalidAccessUntil);
      return;
    }
    if (!isValidPassword(password)) {
      setErrorMessage(messages.invalidPassword);
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage(messages.passwordNotMatch);
      return;
    }

    const newUser = { email: trimmedEmail, username: username.trim(), role, password };
    // the server refuses a date for anyone but an auditor
    const error = await onAdd(isAuditor ? { ...newUser, accessUntil } : newUser);
    if (error) {
      setErrorMessage(error);
      return;
    }
    clear();
  };

  return (
    <Modal isOpen={isOpen} onOpenChange={close}>
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1">{messages.addUser}</ModalHeader>
        <ModalBody>
          <form className="space-y-3" onSubmit={(e) => e.preventDefault()}>
            {errorMessage && <div className="my-3 text-danger-600">{errorMessage}</div>}
            <Input
              size="sm"
              type="email"
              label={messages.email}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <Input size="sm" label={messages.name} value={username} onChange={(e) => setUsername(e.target.value)} />
            <Select
              size="sm"
              label={messages.role}
              selectedKeys={[String(role)]}
              disallowEmptySelection
              onChange={(e) => setRole(Number(e.target.value))}
            >
              {roles.map((r, index) => (
                <SelectItem key={String(index)}>{messages[r.uid]}</SelectItem>
              ))}
            </Select>
            {isAuditor && (
              <Input
                size="sm"
                type="date"
                label={messages.accessUntil}
                min={todayUtc()}
                value={accessUntil}
                onChange={(e) => setAccessUntil(e.target.value)}
              />
            )}
            <Input
              size="sm"
              type="password"
              label={messages.temporaryPassword}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
            />
            <Input
              size="sm"
              type="password"
              label={messages.confirmPassword}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
            />
          </form>
        </ModalBody>
        <ModalFooter>
          <Button variant="light" onPress={close}>
            {messages.close}
          </Button>
          <Button color="primary" onPress={submit}>
            {messages.add}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
