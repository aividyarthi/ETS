import { getTranslations } from 'next-intl/server';
import AccountNav from './AccountNav';
import ProfileSettingsPage from './ProfileSettingsPage';
import { PageType } from '@/types/base';
import { LocaleCodeType } from '@/types/locale';

export default async function Page({ params }: PageType) {
  const { locale } = await params;
  const t = await getTranslations('Auth');
  const messages = {
    profileSettings: t('profile_settings'),
    profileInformation: t('profile_information'),
    email: t('email'),
    showPassword: t('show_password'),
    newUsername: t('new_username'),
    updateUsername: t('update_username'),
    usernameUpdated: t('username_updated'),
    changePassword: t('change_password'),
    currentPassword: t('current_password'),
    newPassword: t('new_password'),
    confirmNewPassword: t('confirm_new_password'),
    updatePassword: t('update_password'),
    passwordUpdated: t('password_updated'),
    changeLocale: t('change_locale'),
    updateLocale: t('update_locale'),
    localeUpdated: t('locale_updated'),
    changeAvatar: t('change_avatar'),
    uploadAvatar: t('upload_avatar'),
    removeAvatar: t('remove_avatar'),
    avatarUpdated: t('avatar_updated'),
    avatarRemoved: t('avatar_removed'),
    maxFileSize5mb: t('max_file_size_5mb'),
    onlyImagesAllowed: t('only_images_allowed'),
    currentPasswordIncorrect: t('current_password_incorrect'),
    updateError: t('update_error'),
    invalidPassword: t('invalid_password'),
    passwordNotMatch: t('password_not_match'),
    usernameEmpty: t('username_empty'),
    invalidLocale: t('invalid_locale'),
  };
  const k = await getTranslations('AssistantKeys');
  const keysMessages = {
    title: k('title'),
    description: k('description'),
    name: k('name'),
    key: k('key'),
    lastUsed: k('last_used'),
    expires: k('expires'),
    active: k('active'),
    expired: k('expired'),
    status: k('status'),
    never: k('never'),
    noKeys: k('no_keys'),
    loadFailed: k('load_failed'),
    newKey: k('new_key'),
    lastsFor: k('lasts_for'),
    days30: k('days_30'),
    days90: k('days_90'),
    days365: k('days_365'),
    create: k('create'),
    keyCreated: k('key_created'),
    showOnce: k('show_once'),
    command: k('command'),
    replaceHint: k('replace_hint'),
    copy: k('copy'),
    copied: k('copied'),
    copyFailed: k('copy_failed'),
    done: k('done'),
    revoke: k('revoke'),
    // filled in on the client
    revokeTitle: k.raw('revoke_title'),
    revokeConfirm: k('revoke_confirm'),
    revoked: k('revoked'),
    close: k('close'),
    actionFailed: k('action_failed'),
  };

  const h = await getTranslations('Header');
  const p = await getTranslations('Project');

  return (
    <div className="flex w-full min-h-[calc(100vh-64px)]">
      <AccountNav
        messages={{
          profile: h('profile'),
          password: h('password'),
          language: h('language'),
          assistantKeys: h('assistant_keys'),
        }}
        label={messages.profileSettings}
        toggleLabel={p('toggle_sidebar')}
      />
      <div className="min-w-0 grow">
        <ProfileSettingsPage messages={messages} keysMessages={keysMessages} locale={locale as LocaleCodeType} />
      </div>
    </div>
  );
}
