import { useTranslations } from 'next-intl';
import HeaderNavbarMenu from './HeaderNavbarMenu';
import { LocaleCodeType } from '@/types/locale';

export default function Header(params: { locale: LocaleCodeType }) {
  const t = useTranslations('Header');
  const p = useTranslations('Project');
  const messages = {
    projects: t('projects'),
    admin: t('admin'),
    auditLog: t('audit_log'),
    account: t('account'),
    profileSettings: t('profile_settings'),
    signUp: t('signup'),
    signIn: t('signin'),
    signOut: t('signout'),
    links: t('links'),
    languages: t('languages'),
    search: t('search'),
    searchHint: t('search_hint'),
    searchNothing: t('search_nothing'),
    searchCount: t.raw('search_count'),
    searchFailed: t('search_failed'),
    searchCases: t('search_cases'),
    searchPlans: t('search_plans'),
    searchRuns: t('search_runs'),
  };
  const sections = {
    project: {
      toggleSidebar: p('toggle_sidebar'),
      home: p('home'),
      testCases: p('test_cases'),
      testPlans: p('test_plans'),
      testRuns: p('test_runs'),
      members: p('members'),
      settings: p('settings'),
    },
    admin: { users: t('users'), auditLog: t('audit_log') },
    account: {
      profile: t('profile'),
      password: t('password'),
      language: t('language'),
      assistantKeys: t('assistant_keys'),
    },
  };

  return <HeaderNavbarMenu messages={messages} sections={sections} locale={params.locale} />;
}
