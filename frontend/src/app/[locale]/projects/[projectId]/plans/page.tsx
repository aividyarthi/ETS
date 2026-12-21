import { getTranslations } from 'next-intl/server';
import PlansPage from './PlansPage';
import { LocaleCodeType } from '@/types/locale';
import { BRAND } from '@/config/brand';
import { getPlansMessages } from '@/utils/plansMessages';

export async function generateMetadata({ params }: { params: Promise<{ locale: LocaleCodeType }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'Plans' });
  return {
    title: `${t('plan_list')} | ${BRAND.name}`,
    robots: { index: false, follow: false },
  };
}

export default async function Page({ params }: { params: Promise<{ projectId: string; locale: string }> }) {
  const { projectId, locale } = await params;
  return <PlansPage projectId={projectId} locale={locale as LocaleCodeType} messages={await getPlansMessages()} />;
}
