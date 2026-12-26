'use client';
import { useState, useContext, useRef } from 'react';
import { Button, Input, addToast, Select, SelectItem } from '@heroui/react';
import { isValidPassword } from '../validate';
import AssistantKeys, { type AssistantKeysMessages } from './AssistantKeys';
import { TokenContext } from '@/utils/TokenProvider';
import { updateUsername, updatePassword, uploadAvatar, deleteAvatar, updateLocale } from '@/utils/usersControl';
import { LocaleCodeType } from '@/types/locale';
import { logError } from '@/utils/errorHandler';
import PageHeader from '@/components/PageHeader';
import PasswordInput from '@/components/PasswordInput';
import SectionCard from '@/components/SectionCard';
import UserAvatar from '@/components/UserAvatar';
import { useRouter, usePathname } from '@/src/i18n/routing';
import { locales } from '@/config/selection';
import { LocaleType } from '@/types/locale';

type ProfileSettingsPageMessages = {
  profileSettings: string;
  profileInformation: string;
  email: string;
  showPassword: string;
  newUsername: string;
  updateUsername: string;
  usernameUpdated: string;
  changePassword: string;
  currentPassword: string;
  newPassword: string;
  confirmNewPassword: string;
  updatePassword: string;
  passwordUpdated: string;
  changeLocale: string;
  updateLocale: string;
  localeUpdated: string;
  changeAvatar: string;
  uploadAvatar: string;
  removeAvatar: string;
  avatarUpdated: string;
  avatarRemoved: string;
  maxFileSize5mb: string;
  onlyImagesAllowed: string;
  currentPasswordIncorrect: string;
  updateError: string;
  invalidPassword: string;
  passwordNotMatch: string;
  usernameEmpty: string;
  invalidLocale: string;
};

type Props = {
  messages: ProfileSettingsPageMessages;
  keysMessages: AssistantKeysMessages;
  locale: LocaleCodeType;
};

export default function ProfileSettingsPage({ messages, keysMessages, locale: defaultLocale }: Props) {
  const context = useContext(TokenContext);

  const router = useRouter();
  const pathname = usePathname();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [username, setUsername] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [locale, setLocale] = useState<LocaleCodeType>(context.token?.user?.locale ?? defaultLocale);
  const [isUpdatingUsername, setIsUpdatingUsername] = useState(false);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
  const [isUpdatingLocale, setIsUpdatingLocale] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);

  const handleUsernameUpdate = async () => {
    if (!username.trim()) {
      addToast({
        title: 'Warning',
        color: 'warning',
        description: messages.usernameEmpty,
      });
      return;
    }

    setIsUpdatingUsername(true);
    try {
      const result = await updateUsername(context.token.access_token, username);
      if (result && result.user) {
        // refresh username
        const newToken = { ...context.token };
        if (newToken.user) {
          newToken.user.username = result.user.username;
        }
        context.setToken(newToken);
        context.storeTokenToLocalStorage(newToken);

        addToast({
          title: 'Success',
          color: 'success',
          description: messages.usernameUpdated,
        });
        setUsername('');
      }
    } catch (error) {
      logError('Error updating username:', error);
      addToast({
        title: 'Error',
        color: 'danger',
        description: messages.updateError,
      });
    } finally {
      setIsUpdatingUsername(false);
    }
  };

  const handlePasswordUpdate = async () => {
    if (!currentPassword || !newPassword) {
      addToast({
        title: 'Warning',
        color: 'warning',
        description: messages.updateError,
      });
      return;
    }

    if (!isValidPassword(newPassword)) {
      addToast({
        title: 'Warning',
        color: 'warning',
        description: messages.invalidPassword,
      });
      return;
    }

    if (newPassword !== confirmPassword) {
      addToast({
        title: 'Warning',
        color: 'warning',
        description: messages.passwordNotMatch,
      });
      return;
    }

    setIsUpdatingPassword(true);
    try {
      const newToken = await updatePassword(context.token.access_token, currentPassword, newPassword);
      context.setToken(newToken);
      context.storeTokenToLocalStorage(newToken);
      addToast({
        title: 'Success',
        color: 'success',
        description: messages.passwordUpdated,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (error) {
      logError('Error updating password:', error);
      if (error instanceof Error && error.cause === 400) {
        addToast({
          title: 'Error',
          color: 'danger',
          description: messages.currentPasswordIncorrect,
        });
      } else {
        addToast({
          title: 'Error',
          color: 'danger',
          description: messages.updateError,
        });
      }
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  const handleLocaleUpdate = async () => {
    if (!locales.some((l) => l.code === locale)) {
      addToast({
        title: 'Warning',
        color: 'warning',
        description: messages.invalidLocale,
      });
      return;
    }

    setIsUpdatingLocale(true);
    try {
      const result = await updateLocale(context.token.access_token, locale);
      if (result && result.user) {
        // refresh locale
        const newToken = { ...context.token };
        if (newToken.user) {
          newToken.user.locale = result.user.locale;
        }
        context.setToken(newToken);
        context.storeTokenToLocalStorage(newToken);

        addToast({
          title: 'Success',
          color: 'success',
          description: messages.localeUpdated,
        });
        const nextLocale = result.user.locale ?? locale;
        setLocale(nextLocale);
        changeLocale(nextLocale);
      }
    } catch (error) {
      logError('Error updating locale:', error);
      addToast({
        title: 'Error',
        color: 'danger',
        description: messages.updateError,
      });
    } finally {
      setIsUpdatingLocale(false);
    }
  };

  async function changeLocale(nextLocale: LocaleCodeType) {
    router.push(pathname, { locale: nextLocale });
  }

  const handleAvatarUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    // Validate file type
    if (!file.type.startsWith('image/')) {
      addToast({
        title: 'Warning',
        color: 'warning',
        description: messages.onlyImagesAllowed,
      });
      return;
    }

    // Validate file size (5MB)
    if (file.size > 5 * 1024 * 1024) {
      addToast({
        title: 'Warning',
        color: 'warning',
        description: messages.maxFileSize5mb,
      });
      return;
    }

    setIsUploadingAvatar(true);
    try {
      const result = await uploadAvatar(context.token.access_token, file);
      if (result && result.user) {
        const newToken = { ...context.token };
        if (newToken.user) {
          newToken.user = result.user;
        }
        context.setToken(newToken);
        context.storeTokenToLocalStorage(newToken);
        addToast({
          title: 'Success',
          color: 'success',
          description: messages.avatarUpdated,
        });
      }
    } catch (error) {
      logError('Error uploading avatar:', error);
      addToast({
        title: 'Error',
        color: 'danger',
        description: messages.updateError,
      });
    } finally {
      setIsUploadingAvatar(false);
      // Reset file input
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleAvatarRemove = async () => {
    setIsUploadingAvatar(true);
    try {
      const result = await deleteAvatar(context.token.access_token);
      if (result && result.user) {
        const newToken = { ...context.token };
        if (newToken.user) {
          newToken.user = result.user;
        }
        context.setToken(newToken);
        context.storeTokenToLocalStorage(newToken);
        addToast({
          title: 'Success',
          color: 'success',
          description: messages.avatarRemoved,
        });
      }
    } catch (error) {
      logError('Error removing avatar:', error);
      addToast({
        title: 'Error',
        color: 'danger',
        description: messages.updateError,
      });
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  if (!context.isSignedIn()) {
    return null;
  }

  // the server lets an auditor change only the password
  const isAuditor = context.isAuditor();

  return (
    <div className="mx-auto w-full max-w-4xl grow px-6 pt-6 pb-10">
      <PageHeader title={messages.profileSettings} />

      <div className="flex flex-col gap-6">
        {!isAuditor && (
          <SectionCard id="profile" title={messages.profileInformation} className="scroll-mt-20">
            <div className="grid gap-6 md:grid-cols-2">
              <div className="flex flex-wrap items-center gap-4 rounded-lg border border-dashed border-default-300 p-4">
                <UserAvatar
                  size={96}
                  username={context.token?.user?.username}
                  avatarPath={context.token?.user?.avatarPath}
                />
                <div className="min-w-0">
                  <h3 className="font-medium">{messages.changeAvatar}</h3>
                  <p className="mb-3 text-sm text-default-500">{messages.maxFileSize5mb}</p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarUpload}
                    className="hidden"
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      color="primary"
                      onPress={() => fileInputRef.current?.click()}
                      isLoading={isUploadingAvatar}
                    >
                      {messages.uploadAvatar}
                    </Button>
                    {context.token?.user?.avatarPath && (
                      <Button
                        size="sm"
                        color="danger"
                        className="text-danger-600"
                        variant="light"
                        onPress={handleAvatarRemove}
                        isLoading={isUploadingAvatar}
                      >
                        {messages.removeAvatar}
                      </Button>
                    )}
                  </div>
                </div>
              </div>
              <form className="flex flex-col gap-3" onSubmit={(e) => e.preventDefault()}>
                <Input size="sm" isReadOnly label={messages.email} value={context.token?.user?.email ?? ''} />
                <Input
                  size="sm"
                  autoComplete="username"
                  label={messages.newUsername}
                  placeholder={context.token?.user?.username || ''}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                />
                <Button
                  className="self-end"
                  color="primary"
                  onPress={handleUsernameUpdate}
                  isLoading={isUpdatingUsername}
                  isDisabled={!username.trim()}
                  size="sm"
                >
                  {messages.updateUsername}
                </Button>
              </form>
            </div>
          </SectionCard>
        )}

        <SectionCard id="password" title={messages.changePassword} className="scroll-mt-20">
          <form className="grid gap-3 md:grid-cols-2" onSubmit={(e) => e.preventDefault()}>
            {/* hidden username field for accessibility */}
            <input
              type="text"
              name="username"
              autoComplete="username"
              value={context.token?.user?.username || ''}
              style={{ display: 'none' }}
              tabIndex={-1}
              readOnly
            />
            <PasswordInput
              size="sm"
              className="md:col-span-2 md:w-1/2 md:pe-1.5"
              showLabel={messages.showPassword}
              autoComplete="current-password"
              label={messages.currentPassword}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
            <PasswordInput
              size="sm"
              showLabel={messages.showPassword}
              autoComplete="new-password"
              label={messages.newPassword}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
            <PasswordInput
              size="sm"
              showLabel={messages.showPassword}
              autoComplete="new-password"
              label={messages.confirmNewPassword}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
          </form>
          <Button
            size="sm"
            className="self-end"
            color="primary"
            onPress={handlePasswordUpdate}
            isLoading={isUpdatingPassword}
            isDisabled={!currentPassword || !newPassword || !confirmPassword}
          >
            {messages.updatePassword}
          </Button>
        </SectionCard>

        {!isAuditor && (
          <>
            <SectionCard id="language" title={messages.changeLocale} className="scroll-mt-20">
              <Select<LocaleType>
                className="md:w-1/2"
                aria-label="change locale"
                selectedKeys={[locale]}
                disabledKeys={[locale]}
                onSelectionChange={(value) => {
                  const selectedLocale = locales.find((locale) => locale.code === value.currentKey);
                  if (!selectedLocale) return;
                  setLocale(selectedLocale.code);
                }}
              >
                {locales.map((locale) => (
                  <SelectItem key={locale.code}>{locale.name}</SelectItem>
                ))}
              </Select>
              <Button
                className="self-end"
                color="primary"
                onPress={handleLocaleUpdate}
                isLoading={isUpdatingLocale}
                isDisabled={locale === context.token?.user?.locale}
                size="sm"
              >
                {messages.updateLocale}
              </Button>
            </SectionCard>

            <AssistantKeys messages={keysMessages} />
          </>
        )}
      </div>
    </div>
  );
}
