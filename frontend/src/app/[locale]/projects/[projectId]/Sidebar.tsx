'use client';
import { projectLinks } from '../../sectionLinks';
import ProjectSwitcher from './ProjectSwitcher';
import SideNav from '@/components/SideNav';
import type { ProjectMessages } from '@/types/project';

type Props = { projectId: string; messages: ProjectMessages; label: string; switchLabel: string };

export default function Sidebar({ projectId, messages, label, switchLabel }: Props) {
  return (
    <SideNav
      items={projectLinks(projectId, messages)}
      label={label}
      toggleLabel={messages.toggleSidebar}
      top={<ProjectSwitcher projectId={projectId} label={switchLabel} />}
    />
  );
}
