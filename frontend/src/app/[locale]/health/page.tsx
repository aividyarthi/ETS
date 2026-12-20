import { getTranslations } from 'next-intl/server';
import HealthPage from './HealthPage';
import { PageType } from '@/types/base';
import { LocaleCodeType } from '@/types/locale';
import { HealthMessages } from '@/types/health';
import { BRAND } from '@/config/brand';

export async function generateMetadata({ params }: { params: Promise<{ locale: LocaleCodeType }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'Health' });
  return {
    title: `${t('health_check')} | ${BRAND.name}`,
    robots: { index: false, follow: false },
  };
}

export default async function Page({ params }: PageType) {
  const { locale } = await params;
  const t = await getTranslations('Health');
  const messages: HealthMessages = {
    health_check: t('health_check'),
    status: t('status'),
    ok: t('ok'),
    error: t('error'),
    api_server: t('api_server'),
    app_version: t('app_version'),
  };

  return (
    <div className="w-full flex items-center justify-center">
      <HealthPage messages={messages} locale={locale as LocaleCodeType} />
    </div>
  );
}
