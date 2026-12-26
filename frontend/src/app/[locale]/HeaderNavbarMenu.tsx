'use client';
import { useState, useContext } from 'react';
import Image from 'next/image';
import {
  Navbar,
  NavbarContent,
  NavbarMenu,
  NavbarMenuToggle,
  NavbarBrand,
  NavbarItem,
  ListboxItem,
  Listbox,
} from '@heroui/react';
import { ArrowRightFromLine, ArrowRightToLine, File, Globe, PenTool, ScrollText, Settings, Shield } from 'lucide-react';
import DropdownAccount from './DropdownAccount';
import DropdownLanguage from './DropdownLanguage';
import { sectionLinks } from './sectionLinks';
import SearchBox from '@/components/SearchBox';
import { currentOf } from '@/components/SideNav';
import { ThemeSwitch } from '@/components/ThemeSwitch';
import { locales } from '@/config/selection';
import { Link, usePathname, useRouter } from '@/src/i18n/routing';
import { TokenContext } from '@/utils/TokenProvider';
import { mayLeave } from '@/utils/formGuard';
import UserAvatar from '@/components/UserAvatar';
import { LocaleCodeType } from '@/types/locale';
import type { SearchMessages } from '@/types/search';
import type { SectionMessages } from '@/types/project';
import { BRAND } from '@/config/brand';

type NabbarMenuMessages = SearchMessages & {
  admin: string;
  auditLog: string;
  account: string;
  profileSettings: string;
  signUp: string;
  signIn: string;
  signOut: string;
  links: string;
  languages: string;
};

type Props = {
  messages: NabbarMenuMessages;
  sections: SectionMessages;
  locale: LocaleCodeType;
};

export default function HeaderNavbarMenu({ messages, sections, locale }: Props) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const context = useContext(TokenContext);

  const links = [
    { uid: 'projects', href: '/projects', label: messages.projects, icon: <File size={16} /> },
    ...(context.isAdmin()
      ? [{ uid: 'admin', href: '/admin', label: messages.admin, icon: <Shield size={16} /> }]
      : context.isAuditor()
        ? [{ uid: 'auditLog', href: '/admin/audit', label: messages.auditLog, icon: <ScrollText size={16} /> }]
        : []),
  ];

  const router = useRouter();
  const pathname = usePathname();
  const pageLinks = context.isSignedIn()
    ? sectionLinks(pathname, sections, { isAdmin: context.isAdmin(), isAuditor: context.isAuditor() })
    : [];
  const isCurrent = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  const menuLinks = [...pageLinks.map(({ key, ...link }) => ({ uid: `section-${key}`, ...link })), ...links];
  const menuHref = currentOf([...menuLinks.map(({ href }) => href), '/account', '/account/settings'], pathname);
  // Users and Admin have the same address: the first one is marked
  const menuUid = menuLinks.find(({ href }) => href === menuHref)?.uid;
  const mark = (isMarked: boolean) =>
    isMarked ? { 'aria-current': 'page' as const, className: 'bg-default-200/70 font-medium' } : {};
  const go = (href: string) => {
    if (mayLeave(href)) router.push(href, { locale: locale });
    setIsMenuOpen(false);
  };
  const changeLocale = (nextLocale: string) => router.push(pathname, { locale: nextLocale });

  return (
    <Navbar
      isMenuOpen={isMenuOpen}
      maxWidth="full"
      position="sticky"
      className="bg-background shadow-[0_1px_0_theme(colors.divider)]"
    >
      <NavbarContent className="basis-1/5 sm:basis-full" justify="start">
        <NavbarBrand as="li" className="gap-3 max-w-fit">
          <Link className="flex justify-start items-center gap-1" href="/" locale={locale}>
            <Image src="/favicon/icon-192.png" width={32} height={32} alt="Logo" />
            <p className="font-bold text-inherit ms-1 whitespace-nowrap">{BRAND.name}</p>
          </Link>
        </NavbarBrand>
        {links.map((link) => (
          <NavbarItem key={link.uid} className="hidden md:flex h-full">
            <Link
              className={`flex h-full items-center border-b-2 px-2 text-sm ${
                isCurrent(link.href)
                  ? 'border-primary font-medium text-link'
                  : 'border-transparent text-default-600 hover:text-foreground'
              }`}
              aria-current={isCurrent(link.href) ? 'true' : undefined}
              href={link.href}
              locale={locale}
            >
              {link.label}
            </Link>
          </NavbarItem>
        ))}
      </NavbarContent>

      <NavbarContent className="basis-1 pl-4" justify="end">
        <SearchBox messages={messages} locale={locale} onLeave={() => setIsMenuOpen(false)} />
        <ThemeSwitch />
        <div className="hidden md:block">
          <DropdownAccount messages={messages} locale={locale} onItemPress={() => {}} />
          {!context.isSignedIn() && <DropdownLanguage locale={locale} onChangeLocale={changeLocale} />}
        </div>
        <NavbarMenuToggle className="md:hidden" onChange={() => setIsMenuOpen(!isMenuOpen)} />
      </NavbarContent>

      <NavbarMenu>
        <div className="mx-4 mt-2 flex flex-col gap-2">
          <p className="font-bold">{messages.links}</p>
          <Listbox
            aria-label="Links"
            itemClasses={{
              base: 'h-10 text-large',
            }}
          >
            {menuLinks.map((link) => (
              <ListboxItem
                key={link.uid}
                title={link.label}
                startContent={link.icon}
                onPress={() => go(link.href)}
                {...mark(link.uid === menuUid)}
              />
            ))}
          </Listbox>

          <p className="font-bold">{messages.account}</p>
          {context.isSignedIn() ? (
            <Listbox
              aria-label="Account links"
              itemClasses={{
                base: 'h-10 text-large',
              }}
            >
              <ListboxItem
                key="account"
                title={messages.account}
                startContent={
                  <UserAvatar
                    size={16}
                    username={context.token?.user?.username}
                    avatarPath={context.token?.user?.avatarPath}
                  />
                }
                onPress={() => go('/account')}
                {...mark(menuHref === '/account')}
              />
              <ListboxItem
                key="profile"
                title={messages.profileSettings}
                startContent={<Settings size={16} />}
                onPress={() => go('/account/settings')}
                {...mark(menuHref === '/account/settings')}
              />
              <ListboxItem
                key="signout"
                title={messages.signOut}
                startContent={<ArrowRightFromLine size={16} />}
                onPress={() => {
                  setIsMenuOpen(false);
                  if (!mayLeave('/account/signin')) return;
                  context.setToken({
                    access_token: '',
                    expires_at: 0,
                    user: null,
                  });
                  context.removeTokenFromLocalStorage();
                  router.push(`/account/signin`, { locale: locale });
                }}
              />
            </Listbox>
          ) : (
            <>
              <Listbox
                aria-label="Account links"
                itemClasses={{
                  base: 'h-10 text-large',
                }}
              >
                <ListboxItem
                  key="signin"
                  startContent={<ArrowRightToLine size={16} />}
                  title={messages.signIn}
                  onPress={() => {
                    router.push('/account/signin', { locale: locale });
                    setIsMenuOpen(false);
                  }}
                />
                <ListboxItem
                  key="signup"
                  title={messages.signUp}
                  startContent={<PenTool size={16} />}
                  onPress={() => {
                    router.push('/account/signup', { locale: locale });
                    setIsMenuOpen(false);
                  }}
                />
              </Listbox>
              <p className="font-bold">{messages.languages}</p>
              <Listbox
                aria-label="Language links"
                itemClasses={{
                  base: 'h-10 text-large',
                }}
              >
                {locales.map((entry) => (
                  <ListboxItem
                    key={entry.code}
                    startContent={<Globe size={16} />}
                    title={entry.name}
                    onPress={() => {
                      changeLocale(entry.code);
                      setIsMenuOpen(false);
                    }}
                  />
                ))}
              </Listbox>
            </>
          )}
        </div>
      </NavbarMenu>
    </Navbar>
  );
}
