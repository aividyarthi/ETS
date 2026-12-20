import { getTranslations } from 'next-intl/server';
import { LocaleCodeType } from '@/types/locale';
import { BRAND } from '@/config/brand';

export async function generateMetadata({ params }: { params: Promise<{ locale: LocaleCodeType }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'Auth' });
  return {
    title: `${t('account')} | ${BRAND.name}`,
    robots: { index: false, follow: false },
  };
}

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div className="w-full flex items-center justify-center">{children}</div>
    </>
  );
}
