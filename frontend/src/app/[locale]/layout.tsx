import '@/styles/globals.css';
import clsx from 'clsx';
import { getTranslations } from 'next-intl/server';
import { NextIntlClientProvider } from 'next-intl';
import Header from './Header';
import { Providers } from './providers';
import { LocaleCodeType } from '@/types/locale';
import { fontSans } from '@/config/fonts';
import { BRAND } from '@/config/brand';

export async function generateMetadata({ params }: { params: Promise<{ locale: LocaleCodeType }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'Header' });

  return {
    title: `${t('title')} | ${BRAND.name}`,
    description: t('description'),
    icons: {
      icon: '/favicon/favicon.ico',
      shortcut: '/favicon/favicon-16x16.png',
      apple: '/favicon/apple-touch-icon.png',
    },
    robots: { index: false, follow: false },
  };
}

export default async function RootLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const locale = (await params).locale as LocaleCodeType;
  const t = await getTranslations('Toast');
  const toastMessages = {
    needSignedIn: t('need_signed_in'),
    sessionExpired: t('session_expired'),
    actionFailed: t('action_failed'),
  };

  return (
    <html lang={locale} suppressHydrationWarning>
      <head />
      <body className={clsx('min-h-[calc(100vh-64px)] bg-background font-sans antialiased', fontSans.variable)}>
        {/* next-intl 4 navigation hooks read the locale from here; messages still go to client components as props. */}
        <NextIntlClientProvider messages={null}>
          <Providers
            themeProps={{ attribute: 'class', defaultTheme: 'light' }}
            tokenProps={{ toastMessages: toastMessages, locale: locale }}
          >
            <div className="relative flex flex-col min-h-screen light:bg-neutral-50 dark:bg-neutral-800">
              <Header locale={locale} />
              <main>{children}</main>
            </div>
          </Providers>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
