'use client';
import { useContext } from 'react';
import { accountLinks } from '../../sectionLinks';
import SideNav from '@/components/SideNav';
import { TokenContext } from '@/utils/TokenProvider';
import type { AccountNavMessages } from '@/types/project';

type Props = { messages: AccountNavMessages; label: string; toggleLabel: string };

export default function AccountNav({ messages, label, toggleLabel }: Props) {
  const context = useContext(TokenContext);
  if (!context.isSignedIn()) return null;
  return <SideNav items={accountLinks(messages, context.isAuditor())} label={label} toggleLabel={toggleLabel} />;
}
