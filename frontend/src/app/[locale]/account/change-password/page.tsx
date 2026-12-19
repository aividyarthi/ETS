import { useTranslations } from 'next-intl';
import ChangePasswordPage from './ChangePasswordPage';
import { PageType } from '@/types/base';
import { LocaleCodeType } from '@/types/locale';

export default function Page({ params }: PageType) {
  const t = useTranslations('Auth');
  const messages = {
    heading: t('change_password_heading'),
    intro: t('change_password_intro'),
    currentPassword: t('current_password'),
    newPassword: t('new_password'),
    confirmNewPassword: t('confirm_new_password'),
    submit: t('update_password'),
    currentPasswordIncorrect: t('current_password_incorrect'),
    updateError: t('update_error'),
    invalidPassword: t('invalid_password'),
    passwordNotMatch: t('password_not_match'),
  };

  return <ChangePasswordPage messages={messages} locale={params.locale as LocaleCodeType} />;
}
