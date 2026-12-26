'use client';
import { useCallback, useEffect, useState, useContext } from 'react';
import { Button, Card, CardBody, Chip, Input, Select, SelectItem, Tab, Tabs, addToast } from '@heroui/react';
import { LayoutGrid, List, Plus, Search, Settings } from 'lucide-react';
import ProjectCards from './ProjectCards';
import ProjectsTable from './ProjectsTable';
import { TokenContext } from '@/utils/TokenProvider';
import { ProjectDialogMessages, ProjectType, ProjectsMessages } from '@/types/project';
import PageHeader from '@/components/PageHeader';
import ProjectDialog from '@/components/ProjectDialog';
import UserAvatar from '@/components/UserAvatar';
import { Link } from '@/src/i18n/routing';
import { filterProjects, type ProjectSort } from '@/utils/filterProjects';
import { fetchProjects, fetchArchivedProjects, createProject, restoreProject } from '@/utils/projectsControl';
import { LocaleCodeType } from '@/types/locale';
import { logError } from '@/utils/errorHandler';

const VIEW_KEY = 'emts-projects-view';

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

  const [text, setText] = useState('');
  const [tab, setTab] = useState<'all' | 'private' | 'public' | 'archived'>('all');
  const [sort, setSort] = useState<ProjectSort>('updated');
  const [isList, setIsList] = useState(false);
  // read after the first render, which must match the server's
  useEffect(() => setIsList(localStorage.getItem(VIEW_KEY) === 'list'), []);
  const chooseView = (list: boolean) => {
    localStorage.setItem(VIEW_KEY, list ? 'list' : 'cards');
    setIsList(list);
  };
  // the tab goes away when the last archived project is restored
  const show = tab === 'archived' && archivedProjects.length === 0 ? 'all' : tab;
  const shown =
    show === 'archived'
      ? filterProjects(archivedProjects, { text, show: 'all', sort })
      : filterProjects(projects, { text, show, sort });
  const user = context.token?.user;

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
    <div className="mx-auto w-full max-w-7xl grow px-6 pt-6 pb-10">
      <Card shadow="none" className="mb-8 border border-divider">
        <CardBody className="flex-row flex-wrap items-center gap-4 p-5">
          <UserAvatar size={48} username={user?.username} avatarPath={user?.avatarPath} />
          <div className="min-w-0 grow wrap-anywhere">
            <p className="text-lg font-semibold">
              {messages.welcome}
              {user?.username && `, ${user.username}`}
            </p>
            <p className="text-sm text-default-500">{user?.email}</p>
          </div>
          <Button
            as={Link}
            href="/account/settings"
            locale={locale}
            variant="flat"
            size="sm"
            startContent={<Settings size={16} />}
          >
            {messages.profileSettings}
          </Button>
        </CardBody>
      </Card>

      <PageHeader
        title={messages.projectList}
        chip={
          <Chip size="sm" variant="flat">
            {shown.length}
          </Chip>
        }
        actions={
          !context.isAuditor() && (
            <Button startContent={<Plus size={16} />} size="sm" color="primary" onPress={openDialogForCreate}>
              {messages.newProject}
            </Button>
          )
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Input
          size="sm"
          className="w-full sm:w-64"
          aria-label={messages.searchProjects}
          placeholder={messages.searchProjects}
          startContent={<Search size={14} />}
          value={text}
          onValueChange={setText}
          isClearable
          onClear={() => setText('')}
        />
        <Tabs
          size="sm"
          className="max-w-full sm:ms-auto"
          aria-label={messages.projectList}
          selectedKey={show}
          onSelectionChange={(key) => setTab(key as typeof tab)}
        >
          <Tab key="all" title={messages.all} />
          <Tab key="private" title={messages.private} />
          <Tab key="public" title={messages.public} />
          {archivedProjects.length > 0 && <Tab key="archived" title={messages.archived} />}
        </Tabs>
        {show !== 'archived' && (
          <>
            {/* the list sorts by its column heads */}
            {!isList && (
              <Select
                size="sm"
                className="w-40"
                aria-label={messages.sortBy}
                disallowEmptySelection
                selectedKeys={[sort]}
                onSelectionChange={(keys) => setSort(Array.from(keys)[0] as ProjectSort)}
              >
                <SelectItem key="updated">{messages.sortUpdated}</SelectItem>
                <SelectItem key="name">{messages.sortName}</SelectItem>
                <SelectItem key="key">{messages.sortKey}</SelectItem>
              </Select>
            )}
            <div role="group" aria-label={messages.view} className="flex rounded-medium bg-default-100 p-0.5">
              {[
                { list: false, label: messages.showCards, Icon: LayoutGrid },
                { list: true, label: messages.showList, Icon: List },
              ].map(({ list, label, Icon }) => (
                <Button
                  key={label}
                  isIconOnly
                  size="sm"
                  variant={isList === list ? 'solid' : 'light'}
                  aria-label={label}
                  aria-pressed={isList === list}
                  onPress={() => chooseView(list)}
                >
                  <Icon size={16} />
                </Button>
              ))}
            </div>
          </>
        )}
      </div>

      {show === 'archived' ? (
        <ProjectsTable key="archived" projects={shown} messages={messages} locale={locale} onRestore={onRestore} />
      ) : isList ? (
        <ProjectsTable projects={shown} messages={messages} locale={locale} />
      ) : (
        <ProjectCards projects={shown} messages={messages} locale={locale} />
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
