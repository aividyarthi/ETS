'use client';
import { useState, useContext, FormEvent } from 'react';
import { Archivo } from 'next/font/google';
import { Input, Button } from '@heroui/react';
import { Eye, EyeOff } from 'lucide-react';
import { signUp, signIn } from './authControl';
import { isValidEmail, isValidPassword } from './validate';
import { Link, NextUiLinkClasses } from '@/src/i18n/routing';
import { UserType, AuthMessages } from '@/types/user';
import { roles, testRunCaseStatus } from '@/config/selection';
import { TokenContext } from '@/utils/TokenProvider';
import { useRouter } from '@/src/i18n/routing';
import Config from '@/config/config';
import { LocaleCodeType } from '@/types/locale';
import Footer from '@/components/Footer';
import { OpenIdIcon } from '@/components/icons';
const apiServer = Config.apiServer;

const archivo = Archivo({ subsets: ['latin'], axes: ['wdth'] });

type Props = {
  isSignup: boolean;
  messages: AuthMessages;
  locale: LocaleCodeType;
  ssoEnabled: boolean;
  signupOpen: boolean;
};

export default function AuthPage({ isSignup, messages, locale, ssoEnabled, signupOpen }: Props) {
  const router = useRouter();
  const context = useContext(TokenContext);
  const [user, setUser] = useState<UserType>({
    id: null,
    email: '',
    password: '',
    username: '',
    role: roles.findIndex((entry) => entry.uid === 'user'),
    avatarPath: '',
    locale: null,
  });
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  // The page reads as a test case: the fields are its steps, the panel shows how it went (dark ink on every status colour, in both themes).
  const [result, setResult] = useState<'untested' | 'passed' | 'failed'>('untested');
  const fail = (message: string) => {
    setErrorMessage(message);
    setResult('failed');
  };

  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const togglePasswordVisibility = () => setIsPasswordVisible(!isPasswordVisible);

  const validate = async (e: FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (!isValidEmail(user.email)) {
      fail(messages.invalidEmail);
      return;
    }

    if (!isValidPassword(user.password)) {
      fail(messages.invalidPassword);
      return;
    }

    if (isSignup) {
      if (!user.username) {
        fail(messages.usernameEmpty);
        return;
      }

      if (user.password !== confirmPassword) {
        fail(messages.passwordDoesNotMatch);
        return;
      }
    }

    await submit();
  };

  const submit = async () => {
    let token;
    setIsSubmitting(true);
    setErrorMessage('');
    setResult('untested');
    if (isSignup) {
      try {
        token = await signUp(user);
      } catch {
        fail(messages.signupError);
        setIsSubmitting(false);
        return;
      }
    } else {
      try {
        token = await signIn(user);
      } catch {
        fail(messages.signinError);
        setIsSubmitting(false);
        return;
      }
    }

    setResult('passed');
    context.setToken(token);
    context.storeTokenToLocalStorage(token);
    router.push(token.user?.mustChangePassword ? '/account/change-password' : '/account', {
      locale: token.user?.locale ?? locale,
    });
  };

  const handleSSOLogin = () => {
    // Redirect to backend OIDC login endpoint
    window.location.href = `${apiServer}/users/oidc/login`;
  };

  const isClosed = isSignup && !signupOpen;
  const inputProps = { variant: 'bordered', labelPlacement: 'outside-top', size: 'lg', radius: 'sm' } as const;
  const passwordProps = {
    ...inputProps,
    type: isPasswordVisible ? 'text' : 'password',
    autoComplete: isSignup ? 'new-password' : 'current-password',
    endContent: (
      <button
        className="rounded-sm p-1"
        type="button"
        aria-label={messages.showPassword}
        aria-pressed={isPasswordVisible}
        onClick={togglePasswordVisibility}
      >
        {isPasswordVisible ? <Eye size={20} /> : <EyeOff size={20} />}
      </button>
    ),
  };

  const steps = [
    <Input
      key="email"
      {...inputProps}
      isRequired
      type="email"
      label={messages.email}
      autoComplete="email"
      onChange={(e) => setUser({ ...user, email: e.target.value })}
    />,
    isSignup && (
      <Input
        key="username"
        {...inputProps}
        isRequired
        type="text"
        label={messages.username}
        autoComplete="username"
        onChange={(e) => setUser({ ...user, username: e.target.value })}
      />
    ),
    <Input
      key="password"
      {...passwordProps}
      label={messages.password}
      onChange={(e) => setUser({ ...user, password: e.target.value })}
    />,
    isSignup && (
      <Input
        key="confirm"
        {...passwordProps}
        label={messages.confirmPassword}
        onChange={(e) => setConfirmPassword(e.target.value)}
      />
    ),
  ].filter(Boolean);

  return (
    <div className={`${archivo.className} w-full min-h-[calc(100vh-64px)] flex flex-col md:flex-row`}>
      <div className="order-last md:order-first grow md:w-1/2 flex flex-col">
        <div className="grow flex flex-col justify-center w-full max-w-lg mx-auto px-6 py-10">
          <h1 className="text-3xl font-semibold tracking-tight">{messages.title}</h1>
          {isClosed ? (
            <p className="mt-4 text-default-600">{messages.signupClosed}</p>
          ) : (
            <form className="mt-8" noValidate onSubmit={validate}>
              <ol className="flex flex-col gap-6">
                {steps.map((field, index) => (
                  <li key={index} className="flex gap-4">
                    <span aria-hidden className="w-5 shrink-0 text-xl/6 font-semibold tabular-nums text-default-500">
                      {index + 1}
                    </span>
                    {field}
                  </li>
                ))}
              </ol>
              <div className="ml-9 mt-8">
                {/* Always present, so screen readers announce a message when it appears */}
                <p role="alert" className={errorMessage ? 'mb-4 text-danger-600 dark:text-danger-500' : ''}>
                  {errorMessage}
                </p>
                <Button type="submit" color="primary" size="lg" radius="sm" fullWidth isLoading={isSubmitting}>
                  {messages.submitTitle}
                </Button>
                {!isSignup && ssoEnabled && (
                  <>
                    <p className="my-3 text-center text-sm text-default-500">{messages.or}</p>
                    <Button
                      color="primary"
                      variant="bordered"
                      size="lg"
                      radius="sm"
                      fullWidth
                      onPress={handleSSOLogin}
                      startContent={<OpenIdIcon />}
                    >
                      {messages.signInWithSso}
                    </Button>
                  </>
                )}
              </div>
            </form>
          )}
          {(isSignup || signupOpen) && (
            <Link
              href={isSignup ? '/account/signin' : '/account/signup'}
              locale={locale}
              className={`${NextUiLinkClasses} ${isClosed ? '' : 'ml-9'} mt-6 self-start underline underline-offset-4`}
            >
              {messages.linkTitle}
            </Link>
          )}
        </div>
        <Footer locale={locale} />
      </div>

      {!isClosed && (
        <div
          className="@container md:w-1/2 flex flex-col justify-end p-6 md:p-10 text-[#030712] transition-colors duration-300 motion-reduce:transition-none"
          style={{ backgroundColor: testRunCaseStatus.find((status) => status.uid === result)?.chartColor }}
        >
          <p className="-ml-[0.04em] text-[15cqi] md:text-[24cqi] leading-[0.9] font-extrabold [font-stretch:75%] tracking-tight wrap-anywhere">
            {messages[result]}
          </p>
          <p className="mt-3 md:mt-8 md:text-xl">
            <span className="font-semibold">{messages.expectedResult}</span>
            <br />
            {messages.expected}
          </p>
        </div>
      )}
    </div>
  );
}
