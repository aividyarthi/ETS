import { redirect } from 'next/navigation';
import { PageType } from '@/types/base';
import { LocaleCodeType } from '@/types/locale';
import Config from '@/config/config';
import LandingPage from '@/src/app/[locale]/LandingPage';

export default async function Home({ params }: PageType) {
  const { locale } = await params;
  if (!Config.isDemoSite) {
    redirect(`/${locale}/projects`);
  }

  return <LandingPage locale={locale as LocaleCodeType} />;
}
