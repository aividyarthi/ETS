import { Card, CardBody, CardHeader, Chip } from '@heroui/react';
import dayjs from 'dayjs';
import { Link } from '@/src/i18n/routing';
import { ProjectType, ProjectsMessages } from '@/types/project';
import PublicityChip from '@/components/PublicityChip';
import { LocaleCodeType } from '@/types/locale';

type Props = { projects: ProjectType[]; messages: ProjectsMessages; locale: LocaleCodeType };

export default function ProjectCards({ projects, messages, locale }: Props) {
  if (projects.length === 0) return <p className="py-10 text-center text-default-500">{messages.noProjectsFound}</p>;

  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {projects.map((project) => (
        <Card key={project.id} as="li" shadow="none" className="border border-divider">
          <CardHeader className="items-start gap-3 pb-0">
            <span className="flex h-10 w-12 shrink-0 items-center justify-center rounded-medium bg-primary text-sm font-semibold text-primary-foreground">
              {project.key}
            </span>
            <Link
              href={`/projects/${project.id}/home`}
              locale={locale}
              className="line-clamp-2 min-w-0 grow self-center font-semibold wrap-anywhere hover:underline underline-offset-4"
              title={project.name}
            >
              {project.name}
            </Link>
          </CardHeader>
          <CardBody className="gap-3">
            <p className="line-clamp-2 grow text-sm text-default-500 wrap-anywhere" title={project.detail ?? undefined}>
              {project.detail}
            </p>
            <div className="flex flex-wrap items-center gap-2 border-t border-divider pt-3 text-xs text-default-500">
              <PublicityChip isPublic={project.isPublic} publicText={messages.public} privateText={messages.private} />
              {project.deletedAt && (
                <Chip size="sm" variant="flat">
                  {messages.archived}
                </Chip>
              )}
              <span className="ms-auto">
                {messages.lastUpdate} {dayjs(project.updatedAt).format('YYYY/MM/DD HH:mm')}
              </span>
            </div>
          </CardBody>
        </Card>
      ))}
    </ul>
  );
}
