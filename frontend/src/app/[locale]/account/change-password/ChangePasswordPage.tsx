'use client';
import { useState, useContext } from 'react';
import { Button, Card, CardHeader, CardBody } from '@heroui/react';
import { isValidPassword } from '../validate';
import PasswordInput from '@/components/PasswordInput';
import { TokenContext } from '@/utils/TokenProvider';
import { updatePassword } from '@/utils/usersControl';
import { useRouter } from '@/src/i18n/routing';
import { LocaleCodeType } from '@/types/locale';
import { logError } from '@/utils/errorHandler';

type Messages = {
  heading: string;
  intro: string;
  currentPassword: string;
  newPassword: string;
  confirmNewPassword: string;
  showPassword: string;
  submit: string;
  currentPasswordIncorrect: string;
  updateError: string;
  invalidPassword: string;
  passwordNotMatch: string;
};

type Props = {
  messages: Messages;
  locale: LocaleCodeType;
};

// Works from the stored sign-in response only: the server rejects every other call until the password is changed.
export default function ChangePasswordPage({ messages, locale }: Props) {
  const router = useRouter();
  const context = useContext(TokenContext);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const submit = async () => {
    if (!isValidPassword(newPassword)) {
      setErrorMessage(messages.invalidPassword);
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMessage(messages.passwordNotMatch);
      return;
    }

    setIsSubmitting(true);
    try {
      const token = await updatePassword(context.token.access_token, currentPassword, newPassword);
      context.setToken(token);
      context.storeTokenToLocalStorage(token);
      router.push('/account', { locale: token.user?.locale ?? locale });
    } catch (error) {
      logError('Error updating password:', error);
      const wrongCurrent = error instanceof Error && error.cause === 400;
      setErrorMessage(wrongCurrent ? messages.currentPasswordIncorrect : messages.updateError);
      setIsSubmitting(false);
    }
  };

  return (
    <Card shadow="none" className="mx-6 mt-8 w-full max-w-[480px] border border-divider">
      <CardHeader className="px-4 pt-4 pb-0">
        <h1 className="text-large font-bold">{messages.heading}</h1>
      </CardHeader>
      <CardBody className="px-4 pt-2 pb-4">
        <p className="text-default-600">{messages.intro}</p>
        <form onSubmit={(e) => e.preventDefault()}>
          {errorMessage && (
            <div role="alert" className="my-3 text-danger-600 dark:text-danger-500">
              {errorMessage}
            </div>
          )}
          <PasswordInput
            showLabel={messages.showPassword}
            label={messages.currentPassword}
            variant="bordered"
            autoComplete="current-password"
            className="mt-3"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
          />
          <PasswordInput
            showLabel={messages.showPassword}
            label={messages.newPassword}
            variant="bordered"
            autoComplete="new-password"
            className="mt-3"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
          <PasswordInput
            showLabel={messages.showPassword}
            label={messages.confirmNewPassword}
            variant="bordered"
            autoComplete="new-password"
            className="mt-3"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />
          <div className="flex justify-end mt-3">
            <Button
              color="primary"
              onPress={submit}
              isLoading={isSubmitting}
              isDisabled={!currentPassword || !newPassword || !confirmPassword}
            >
              {messages.submit}
            </Button>
          </div>
        </form>
      </CardBody>
    </Card>
  );
}
