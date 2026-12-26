import { getTranslations } from 'next-intl/server';
import MembersPage from './MembersPage';
import { LocaleCodeType } from '@/types/locale';
import { BRAND } from '@/config/brand';

export async function generateMetadata({ params }: { params: Promise<{ locale: LocaleCodeType }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'Members' });
  return {
    title: `${t('member_management')} | ${BRAND.name}`,
    robots: { index: false, follow: false },
  };
}

export default async function Page({ params }: { params: Promise<{ projectId: string; locale: string }> }) {
  const { projectId } = await params;
  const t = await getTranslations('Members');
  const messages = {
    memberManagement: t('member_management'),
    avatar: t('avatar'),
    email: t('email'),
    username: t('username'),
    role: t('role'),
    lastSignIn: t('last_sign_in'),
    manager: t('manager'),
    developer: t('developer'),
    reporter: t('reporter'),
    auditor: t('auditor'),
    delete: t('delete'),
    deleteMember: t('deleteMember'),
    noMembersFound: t('no_members_found'),
    addMember: t('add_member'),
    userNameOrEmail: t('user_name_or_email'),
    close: t('close'),
    add: t('add'),
    areYouSure: t('are_you_sure'),
    memberAdded: t('member_added'),
    roleChanged: t('role_changed'),
    memberDeleted: t('member_deleted'),
    deactivated: t('deactivated'),
    all: t('all'),
    managers: t('managers'),
    developers: t('developers'),
    reporters: t('reporters'),
    searchMembers: t('search_members'),
  };

  return (
    <>
      <MembersPage projectId={projectId} messages={messages} />
    </>
  );
}
