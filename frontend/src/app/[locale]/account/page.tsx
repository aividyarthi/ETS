import { getTranslations } from 'next-intl/server';
import AccountPage from './AccountPage';
import { PageType } from '@/types/base';
import { LocaleCodeType } from '@/types/locale';

export default async function Page({ params }: PageType) {
  const { locale } = await params;
  const t = await getTranslations('Auth');
  const messages = {
    yourProjects: t('your_projects'),
    public: t('public'),
    private: t('private'),
    notOwnAnyProjects: t('not_own_any_projects'),
    findProjects: t('find_projects'),
    profileSettings: t('profile_settings'),
    archived: (await getTranslations('Projects'))('archived'),
  };

  return <AccountPage messages={messages} locale={locale as LocaleCodeType} />;
}
