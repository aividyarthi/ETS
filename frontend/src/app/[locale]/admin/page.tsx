import { getTranslations } from 'next-intl/server';
import AdminPage from './AdminPage';
import { PageType } from '@/types/base';
import { LocaleCodeType } from '@/types/locale';
import { AdminMessages } from '@/types/user';
import { BRAND } from '@/config/brand';

export async function generateMetadata({ params }: { params: Promise<{ locale: LocaleCodeType }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'Admin' });
  return {
    title: `${t('user_management')} | ${BRAND.name}`,
    robots: { index: false, follow: false },
  };
}

export default async function Page({ params }: PageType) {
  const { locale } = await params;
  const t = await getTranslations('Admin');
  const messages: AdminMessages = {
    userManagement: t('user_management'),
    avatar: t('avatar'),
    id: t('id'),
    email: t('email'),
    username: t('username'),
    role: t('role'),
    administrator: t('administrator'),
    user: t('user'),
    auditor: t('auditor'),
    noUsersFound: t('no_users_found'),
    quitAdmin: t('quit_admin'),
    quit: t('quit'),
    quitConfirm: t('quit_confirm'),
    close: t('close'),
    roleChanged: t('role_changed'),
    lostAdminAuth: t('lost_admin_auth'),
    atLeast: t('at_least'),
    resetPassword: t('reset_password'),
    reset: t('reset'),
    invalidPassword: t('invalid_password'),
    passwordNotMatch: t('password_not_match'),
    addUser: t('add_user'),
    name: t('name'),
    status: t('status'),
    lastSignIn: t('last_sign_in'),
    active: t('active'),
    deactivated: t('deactivated'),
    deactivate: t('deactivate'),
    reactivate: t('reactivate'),
    temporaryPassword: t('temporary_password'),
    confirmPassword: t('confirm_password'),
    add: t('add'),
    invalidEmail: t('invalid_email'),
    userExists: t('user_exists'),
    userAdded: t('user_added'),
    userDeactivated: t('user_deactivated'),
    userReactivated: t('user_reactivated'),
    actionFailed: t('action_failed'),
    passwordReset: t('password_reset'),
    auditLog: t('audit_log'),
    administrators: t('administrators'),
    users: t('users'),
    auditors: t('auditors'),
    all: t('all'),
    searchUsers: t('search_users'),
    actions: t('actions'),
    accessUntil: t('access_until'),
    // filled in on the client
    until: t.raw('until'),
    accessEnded: t.raw('access_ended'),
    changeEndDate: t('change_end_date'),
    endDateChanged: t('end_date_changed'),
    invalidAccessUntil: t('invalid_access_until'),
    save: t('save'),
  };

  return <AdminPage messages={messages} locale={locale as LocaleCodeType} />;
}
