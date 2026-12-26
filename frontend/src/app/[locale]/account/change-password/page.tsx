import { getTranslations } from 'next-intl/server';
import ChangePasswordPage from './ChangePasswordPage';
import { PageType } from '@/types/base';
import { LocaleCodeType } from '@/types/locale';

export default async function Page({ params }: PageType) {
  const { locale } = await params;
  const t = await getTranslations('Auth');
  const messages = {
    heading: t('change_password_heading'),
    intro: t('change_password_intro'),
    currentPassword: t('current_password'),
    newPassword: t('new_password'),
    confirmNewPassword: t('confirm_new_password'),
    showPassword: t('show_password'),
    submit: t('update_password'),
    currentPasswordIncorrect: t('current_password_incorrect'),
    updateError: t('update_error'),
    invalidPassword: t('invalid_password'),
    passwordNotMatch: t('password_not_match'),
  };

  return <ChangePasswordPage messages={messages} locale={locale as LocaleCodeType} />;
}
