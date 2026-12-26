'use client';
import { useState, useEffect, useContext } from 'react';
import { Button, Card, CardHeader, CardFooter, Chip } from '@heroui/react';
import { ArrowRight, Settings } from 'lucide-react';
import { Link, NextUiLinkClasses } from '@/src/i18n/routing';
import { TokenContext } from '@/utils/TokenProvider';
import { fetchMyProjects, fetchProjects } from '@/utils/projectsControl';
import { ProjectType } from '@/types/project';
import PublicityChip from '@/components/PublicityChip';
import UserAvatar from '@/components/UserAvatar';
import { LocaleCodeType } from '@/types/locale';
import { logError } from '@/utils/errorHandler';

type AccountPageMessages = {
  yourProjects: string;
  public: string;
  private: string;
  notOwnAnyProjects: string;
  findProjects: string;
  profileSettings: string;
  archived: string;
};

type Props = {
  messages: AccountPageMessages;
  locale: LocaleCodeType;
};

export default function AccountPage({ messages, locale }: Props) {
  const context = useContext(TokenContext);
  const [myProjects, setMyProjects] = useState<ProjectType[]>([]);

  useEffect(() => {
    async function fetchDataEffect() {
      if (!context.isSignedIn()) {
        return;
      }

      try {
        // an auditor owns none: show the ones it was added to
        const fetchList = context.isAuditor() ? fetchProjects : fetchMyProjects;
        const data = await fetchList(context.token.access_token);
        setMyProjects(data);
      } catch (error: unknown) {
        logError('Error fetching data:', error);
      }
    }

    fetchDataEffect();
  }, [context]);

  return (
    <>
      {context.isSignedIn() && (
        <div className="mx-auto w-full max-w-4xl grow px-6 pt-6 pb-10">
          <Card shadow="none" className="mb-8 border border-divider">
            <CardHeader className="flex flex-wrap justify-between gap-3 p-4">
              <div className="flex min-w-0 items-center gap-4">
                <UserAvatar
                  size={48}
                  username={context.token?.user?.username}
                  avatarPath={context.token?.user?.avatarPath}
                />
                <div className="min-w-0 wrap-anywhere">
                  <h1 className="text-xl font-bold">{context.token?.user?.username}</h1>
                  <p className="text-default-500">{context.token?.user?.email}</p>
                </div>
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
            </CardHeader>
          </Card>

          <div>
            <h2 className="mb-3 font-semibold">{messages.yourProjects}</h2>
            {myProjects.length > 0 ? (
              myProjects.map((myProject, myProjectsIndex) => {
                return (
                  <Card
                    key={myProject.id}
                    shadow="none"
                    className={`border border-divider ${myProjectsIndex !== 0 ? 'mt-3' : ''}`}
                  >
                    <CardHeader className="flex gap-6 pb-0">
                      <Link href={`/projects/${myProject.id}/home`} locale={locale} className={NextUiLinkClasses}>
                        {myProject.name}
                      </Link>
                      {myProject.deletedAt && (
                        <Chip size="sm" variant="flat">
                          {messages.archived}
                        </Chip>
                      )}
                    </CardHeader>
                    <CardFooter className="justify-between gap-3 pt-0">
                      <p className="min-w-0 text-small text-default-500 wrap-anywhere">{myProject.detail}</p>
                      <PublicityChip
                        isPublic={myProject.isPublic}
                        publicText={messages.public}
                        privateText={messages.private}
                      />
                    </CardFooter>
                  </Card>
                );
              })
            ) : (
              <>
                <span className="text-default-500 me-2">{messages.notOwnAnyProjects}</span>
                <Button
                  as={Link}
                  href={`/projects/`}
                  locale={locale}
                  variant="flat"
                  size="sm"
                  endContent={<ArrowRight size={12} />}
                >
                  {messages.findProjects}
                </Button>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
