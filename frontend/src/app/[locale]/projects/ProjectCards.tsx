import { Card, CardBody, CardHeader, Chip, Progress } from '@heroui/react';
import { Clipboard, FlaskConical, Folder } from 'lucide-react';
import dayjs from 'dayjs';
import { Link } from '@/src/i18n/routing';
import { ProjectType, ProjectsMessages } from '@/types/project';
import PublicityChip from '@/components/PublicityChip';
import StarButton from '@/components/StarButton';
import UserAvatar from '@/components/UserAvatar';
import { passRate } from '@/utils/passRate';
import { LocaleCodeType } from '@/types/locale';
import type { ProjectStats } from '@/types/stats';

type Props = {
  projects: ProjectType[];
  /** Undefined while there are none: the cards then show no numbers. */
  stats?: Map<number, ProjectStats>;
  /** Undefined for an auditor and while unknown: there are then no stars. */
  starred?: Set<number>;
  onStar: (projectId: number, isStarred: boolean) => void;
  messages: ProjectsMessages;
  locale: LocaleCodeType;
};

function Numbers({ stats, messages }: { stats: ProjectStats; messages: ProjectsMessages }) {
  const { cases, passedCases, people, peopleCount } = stats;
  const more = peopleCount - people.length;
  return (
    <>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-default-500">
        {[
          { Icon: Folder, text: `${messages.folders}: ${stats.folders}` },
          { Icon: Clipboard, text: `${messages.testCases}: ${cases}` },
          {
            Icon: FlaskConical,
            text:
              `${messages.testRuns}: ${stats.runs}` +
              (stats.openRuns ? ` (${messages.openCount.replace('{count}', String(stats.openRuns))})` : ''),
          },
        ].map(({ Icon, text }) => (
          <span key={text} className="flex items-center gap-1">
            <Icon size={14} aria-hidden="true" />
            {text}
          </span>
        ))}
      </div>
      <div>
        <div className="mb-1 flex flex-wrap justify-between gap-x-3 text-xs">
          <span className="font-semibold">
            {messages.passRate}: {passRate(passedCases, cases)}
          </span>
          {cases > 0 && (
            <span className="text-default-500">
              {messages.ofCases.replace('{passed}', String(passedCases)).replace('{total}', String(cases))}
            </span>
          )}
        </div>
        <Progress
          size="sm"
          color="success"
          aria-label={messages.passRate}
          valueLabel={passRate(passedCases, cases)}
          value={passedCases}
          maxValue={Math.max(cases, 1)}
        />
      </div>
      <div
        role="img"
        aria-label={`${messages.people}: ${[...people.map((p) => p.username), ...(more ? [`+${more}`] : [])].join(', ')}`}
        title={people.map((p) => p.username).join(', ')}
        className="flex items-center -space-x-1.5"
      >
        {people.map((person) => (
          <span key={person.id} className="rounded-full ring-2 ring-content1">
            <UserAvatar size={24} username={person.username} avatarPath={person.avatarPath} />
          </span>
        ))}
        {more > 0 && <span className="ps-3 text-xs text-default-500">+{more}</span>}
      </div>
    </>
  );
}

export default function ProjectCards({ projects, stats, starred, onStar, messages, locale }: Props) {
  if (projects.length === 0) return <p className="py-10 text-center text-default-500">{messages.noProjectsFound}</p>;

  const numbersOf = (id: number) => {
    const row = stats?.get(id);
    return row && <Numbers stats={row} messages={messages} />;
  };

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
            {starred && (
              <StarButton
                label={`${messages.star}: ${project.name}`}
                isStarred={starred.has(project.id)}
                onChange={(isStarred) => onStar(project.id, isStarred)}
              />
            )}
          </CardHeader>
          <CardBody className="gap-3">
            <p className="line-clamp-2 grow text-sm text-default-500 wrap-anywhere" title={project.detail ?? undefined}>
              {project.detail}
            </p>
            {numbersOf(project.id)}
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
