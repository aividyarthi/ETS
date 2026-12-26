'use client';
import { useContext } from 'react';
import { accountLinks } from '../../sectionLinks';
import SideNav from '@/components/SideNav';
import { TokenContext } from '@/utils/TokenProvider';
import type { AccountNavMessages } from '@/types/project';

type Props = { messages: AccountNavMessages; label: string; toggleLabel: string };

export default function AccountNav({ messages, label, toggleLabel }: Props) {
  const context = useContext(TokenContext);
  // before the sign-in is known it is there without links, or the page would move under a click
  const items = context.isSignedIn() ? accountLinks(messages, context.isAuditor()) : [];
  return <SideNav items={items} label={label} toggleLabel={toggleLabel} />;
}
