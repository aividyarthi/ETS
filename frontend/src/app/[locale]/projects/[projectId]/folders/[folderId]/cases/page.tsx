import { getTranslations } from 'next-intl/server';
import { LocaleCodeType } from '@/types/locale';
import { BRAND } from '@/config/brand';

export async function generateMetadata({ params }: { params: Promise<{ locale: LocaleCodeType }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'Cases' });
  return {
    title: `${t('test_case_list')} | ${BRAND.name}`,
    robots: { index: false, follow: false },
  };
}

// The layout shows the case table; with no case open there is nothing else to render.
export default function Page() {
  return null;
}
