'use client';
import { useCallback, useEffect, useState, useContext } from 'react';
import { Button, addToast } from '@heroui/react';
import { Plus } from 'lucide-react';
import ProjectsTable from './ProjectsTable';
import { TokenContext } from '@/utils/TokenProvider';
import { ProjectDialogMessages, ProjectType, ProjectsMessages } from '@/types/project';
import ProjectDialog from '@/components/ProjectDialog';
import { fetchProjects, fetchArchivedProjects, createProject, restoreProject } from '@/utils/projectsControl';
import { LocaleCodeType } from '@/types/locale';
import { logError } from '@/utils/errorHandler';

export type Props = {
  messages: ProjectsMessages;
  projectDialogMessages: ProjectDialogMessages;
  locale: LocaleCodeType;
};

export default function ProjectsPage({ messages, projectDialogMessages, locale }: Props) {
  const context = useContext(TokenContext);
  const [projects, setProjects] = useState<ProjectType[]>([]);
  const [archivedProjects, setArchivedProjects] = useState<ProjectType[]>([]);

  const load = useCallback(async () => {
    if (!context.isSignedIn()) {
      return;
    }
    try {
      setProjects(await fetchProjects(context.token.access_token));
      // an auditor's archived projects are in the list above
      if (!context.isAuditor()) setArchivedProjects(await fetchArchivedProjects(context.token.access_token));
    } catch (error: unknown) {
      logError('Error fetching data:', error);
    }
  }, [context]);

  useEffect(() => {
    load();
  }, [load]);

  const onRestore = async (projectId: number) => {
    try {
      await restoreProject(context.token.access_token, projectId);
    } catch {
      addToast({ title: 'Error', color: 'danger', description: context.toastMessages.actionFailed });
      return;
    }
    await load();
    context.refreshProjectRoles();
  };

  // project dialog
  const [isProjectDialogOpen, setIsProjectDialogOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<ProjectType | null>(null);
  const openDialogForCreate = () => {
    setIsProjectDialogOpen(true);
    setEditingProject(null);
  };

  const closeDialog = () => {
    setIsProjectDialogOpen(false);
    setEditingProject(null);
  };

  const onSubmit = async (name: string, key: string, detail: string, isPublic: boolean) => {
    const newProject = await createProject(context.token.access_token, name, key, detail, isPublic);
    setProjects([...projects, newProject]);

    // refresh project roles
    context.refreshProjectRoles();
    closeDialog();
  };

  return (
    <div className="container mx-auto max-w-3xl pt-16 px-6 grow">
      <div className="w-full p-3 flex items-center justify-between">
        <h3 className="font-bold">{messages.projectList}</h3>
        <div>
          {!context.isAuditor() && (
            <Button startContent={<Plus size={16} />} size="sm" color="primary" onPress={openDialogForCreate}>
              {messages.newProject}
            </Button>
          )}
        </div>
      </div>

      <ProjectsTable projects={projects} messages={messages} locale={locale} />

      {archivedProjects.length > 0 && (
        <>
          <h3 className="font-bold p-3 mt-6">{messages.archived}</h3>
          <ProjectsTable projects={archivedProjects} messages={messages} locale={locale} onRestore={onRestore} />
        </>
      )}

      <ProjectDialog
        isOpen={isProjectDialogOpen}
        editingProject={editingProject}
        onCancel={closeDialog}
        onSubmit={onSubmit}
        projectDialogMessages={projectDialogMessages}
      />
    </div>
  );
}
