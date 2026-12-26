'use client';
import { useContext } from 'react';
import { adminLinks } from '../sectionLinks';
import SideNav from '@/components/SideNav';
import { TokenContext } from '@/utils/TokenProvider';
import type { AdminNavMessages } from '@/types/project';

type Props = { messages: AdminNavMessages; label: string; toggleLabel: string };

/** Only for admins: an auditor has the audit log and nothing else here. */
export default function AdminNav({ messages, label, toggleLabel }: Props) {
  const context = useContext(TokenContext);
  if (context.isSignedIn() && !context.isAdmin()) return null;
  // before the sign-in is known it is there without links, or the page would move under a click
  return <SideNav items={context.isAdmin() ? adminLinks(messages) : []} label={label} toggleLabel={toggleLabel} />;
}
