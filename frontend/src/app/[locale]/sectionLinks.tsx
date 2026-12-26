import {
  Bot,
  ChartColumnStacked,
  ClipboardList,
  FlaskConical,
  Globe,
  ListChecks,
  Lock,
  ScrollText,
  Settings,
  UserRound,
  Users,
} from 'lucide-react';
import type { NavItem } from '@/components/SideNav';
import type { AccountNavMessages, AdminNavMessages, ProjectMessages, SectionMessages } from '@/types/project';

const SIZE = 20;

export const projectLinks = (projectId: string, messages: ProjectMessages): NavItem[] => {
  const base = `/projects/${projectId}`;
  return [
    { key: 'home', label: messages.home, href: `${base}/home`, icon: <ChartColumnStacked size={SIZE} /> },
    { key: 'cases', label: messages.testCases, href: `${base}/folders`, icon: <ClipboardList size={SIZE} /> },
    { key: 'plans', label: messages.testPlans, href: `${base}/plans`, icon: <ListChecks size={SIZE} /> },
    { key: 'runs', label: messages.testRuns, href: `${base}/runs`, icon: <FlaskConical size={SIZE} /> },
    { key: 'members', label: messages.members, href: `${base}/members`, icon: <Users size={SIZE} /> },
    { key: 'settings', label: messages.settings, href: `${base}/settings`, icon: <Settings size={SIZE} /> },
  ];
};

export const adminLinks = (messages: AdminNavMessages): NavItem[] => [
  { key: 'users', label: messages.users, href: '/admin', icon: <Users size={SIZE} /> },
  { key: 'audit', label: messages.auditLog, href: '/admin/audit', icon: <ScrollText size={SIZE} /> },
];

/** Parts of the one settings page. An auditor may only change the password. */
export const accountLinks = (messages: AccountNavMessages, isAuditor: boolean): NavItem[] => {
  const page = '/account/settings';
  const links = [
    { key: 'profile', label: messages.profile, href: `${page}#profile`, icon: <UserRound size={SIZE} /> },
    { key: 'password', label: messages.password, href: `${page}#password`, icon: <Lock size={SIZE} /> },
    { key: 'language', label: messages.language, href: `${page}#language`, icon: <Globe size={SIZE} /> },
    { key: 'keys', label: messages.assistantKeys, href: `${page}#assistant-keys`, icon: <Bot size={SIZE} /> },
  ];
  return isAuditor ? links.filter(({ key }) => key === 'password') : links;
};

/** What the sidebar of this page holds, for the menu of a narrow screen. */
export const sectionLinks = (
  pathname: string,
  messages: SectionMessages,
  { isAdmin, isAuditor }: { isAdmin: boolean; isAuditor: boolean }
): NavItem[] => {
  const projectId = pathname.match(/^\/projects\/(\d+)/)?.[1];
  if (projectId) return projectLinks(projectId, messages.project);
  if (/^\/admin(\/|$)/.test(pathname)) return isAdmin ? adminLinks(messages.admin) : [];
  if (pathname === '/account/settings') return accountLinks(messages.account, isAuditor);
  return [];
};
