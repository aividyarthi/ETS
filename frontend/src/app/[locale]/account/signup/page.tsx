import { getTranslations } from 'next-intl/server';
import { fetchSignupOpen } from '../authControl';
import AuthPage from '../authPage';
import { PageType } from '@/types/base';
import { LocaleCodeType } from '@/types/locale';
import { BRAND } from '@/config/brand';

export async function generateMetadata({ params }: { params: Promise<{ locale: LocaleCodeType }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'Auth' });
  return {
    title: `${t('signup')} | ${BRAND.name}`,
    robots: { index: false, follow: false },
  };
}

export default async function Page({ params }: PageType) {
  const { locale } = await params;
  const signupOpen = await fetchSignupOpen();
  const t = await getTranslations('Auth');
  const tc = await getTranslations('Case');
  const ts = await getTranslations('RunCaseStatus');
  const messages = {
    title: t('signup'),
    linkTitle: t('or_signin'),
    submitTitle: t('signup'),
    signInWithSso: t('signin_with_sso'),
    or: t('or_sso'),
    email: t('email'),
    username: t('username'),
    password: t('password'),
    confirmPassword: t('confirm_password'),
    invalidEmail: t('invalid_email'),
    invalidPassword: t('invalid_password'),
    usernameEmpty: t('username_empty'),
    passwordDoesNotMatch: t('password_not_match'),
    EmailAlreadyExist: t('email_already_exist'),
    emailNotExist: t('email_not_exist'),
    signupError: t('signup_error'),
    signinError: t('signin_error'),
    signupClosed: t('signup_closed'),
    showPassword: t('show_password'),
    expectedResult: tc('expected_result'),
    expected: t('signup_expected'),
    untested: ts('untested'),
    passed: ts('passed'),
    failed: ts('failed'),
  };
  return (
    <>
      <AuthPage
        isSignup={true}
        messages={messages}
        locale={locale as LocaleCodeType}
        ssoEnabled={false}
        signupOpen={signupOpen}
      />
    </>
  );
}
