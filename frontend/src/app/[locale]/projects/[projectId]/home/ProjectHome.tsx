'use client';
import { useState, useEffect, useContext } from 'react';
import { Button, Card, CardBody, Chip, Progress } from '@heroui/react';
import { Activity, Clipboard, Download, FlaskConical, Folder, Plus, Settings, Users } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useCrumbs } from '../ProjectKeyProvider';
import { aggregateBasicInfo, aggregateTestPriority, aggregateTestType, aggregateProgress } from './aggregate';
import { HomeMessages } from './page';
import TestTypesChart from './TestTypesDonutChart';
import TestPriorityChart from './TestPriorityDonutChart';
import TestProgressBarChart from './TestProgressColumnChart';
import Config from '@/config/config';
import { TokenContext } from '@/utils/TokenProvider';
import { ProgressSeriesType } from '@/types/run';
import PageHeader from '@/components/PageHeader';
import PublicityChip from '@/components/PublicityChip';
import StatCard from '@/components/StatCard';
import { Link } from '@/src/i18n/routing';
import { TestRunCaseStatusMessages } from '@/types/status';
import { TestTypeMessages } from '@/types/testType';
import { PriorityMessages } from '@/types/priority';
import { ProjectType } from '@/types/project';
import { CasePriorityCountType, CaseTypeCountType } from '@/types/chart';
import type { ProjectStats } from '@/types/stats';
import { passRate } from '@/utils/passRate';
import { fetchProjectStats } from '@/utils/statsControl';
import { logError } from '@/utils/errorHandler';

const apiServer = Config.apiServer;

export async function fetchHome(jwt: string, projectId: number) {
  const fetchOptions = {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${jwt}`,
    },
  };

  const url = `${apiServer}/home/${projectId}`;

  const response = await fetch(url, fetchOptions);
  if (!response.ok) {
    throw new Error(`HTTP error! Status: ${response.status}`);
  }
  const data = await response.json();
  return data;
}

type Props = {
  projectId: string;
  messages: HomeMessages;
  testRunCaseStatusMessages: TestRunCaseStatusMessages;
  testTypeMessages: TestTypeMessages;
  priorityMessages: PriorityMessages;
};

export function ProjectHome({
  projectId,
  messages,
  testRunCaseStatusMessages,
  testTypeMessages,
  priorityMessages,
}: Props) {
  const context = useContext(TokenContext);
  const { theme } = useTheme();
  const [project, setProject] = useState<ProjectType>({
    id: 0,
    key: '',
    name: '',
    detail: '',
    isPublic: false,
    userId: 0,
    createdAt: '',
    updatedAt: '',
    deletedAt: null,
    Folders: [],
    Runs: [],
  });
  const [stats, setStats] = useState<ProjectStats>();
  const [folderNum, setFolderNum] = useState(0);
  const [caseNum, setCaseNum] = useState(0);
  const [runNum, setRunNum] = useState(0);
  const [typesCounts, setTypesCounts] = useState<CaseTypeCountType[]>([]);
  const [priorityCounts, setPriorityCounts] = useState<CasePriorityCountType[]>([]);
  const [progressCategories, setProgressCategories] = useState<string[]>([]);
  const [progressSeries, setProgressSeries] = useState<ProgressSeriesType[]>([]);

  useEffect(() => {
    async function fetchDataEffect() {
      if (!context.isSignedIn()) {
        return;
      }

      try {
        const data = await fetchHome(context.token.access_token, Number(projectId));
        setProject(data);
      } catch (error: unknown) {
        logError('Error in effect:', error);
      }
    }

    fetchDataEffect();
  }, [context, projectId]);

  useEffect(() => {
    if (!context.isSignedIn()) return;
    let isStale = false;
    fetchProjectStats(context.token.access_token, Number(projectId)).then(
      (answer) => !isStale && setStats(answer.get(Number(projectId))),
      (error: unknown) => {
        if (isStale) return;
        setStats(undefined);
        logError('Error fetching project numbers', error);
      }
    );
    return () => {
      isStale = true;
    };
  }, [context, projectId]);

  useEffect(() => {
    async function aggregate() {
      if (!project) {
        return;
      }
      const { folderNum, runNum, caseNum } = aggregateBasicInfo(project);
      setFolderNum(folderNum);
      setRunNum(runNum);
      setCaseNum(caseNum);

      const typeRet = aggregateTestType(project);
      setTypesCounts([...typeRet]);

      const priorityRet = aggregateTestPriority(project);
      setPriorityCounts([...priorityRet]);

      const { series, categories } = aggregateProgress(project, testRunCaseStatusMessages);
      setProgressSeries([...series]);
      setProgressCategories([...categories]);
    }

    aggregate();
  }, [project, testRunCaseStatusMessages]);

  const crumbs = useCrumbs();
  const base = `/projects/${projectId}`;
  const isLoaded = project.id !== 0;
  const nothing = <p className="py-10 text-center text-sm text-default-500">{messages.nothingYet}</p>;

  return (
    <div className="mx-auto w-full max-w-6xl grow px-6 pt-6 pb-10">
      <PageHeader
        title={project.name}
        chip={
          isLoaded && (
            <>
              <Chip size="sm" variant="flat">
                {project.key}
              </Chip>
              <PublicityChip isPublic={project.isPublic} publicText={messages.public} privateText={messages.private} />
            </>
          )
        }
        crumbs={crumbs}
        subtitle={project.detail}
        actions={
          <>
            {context.isProjectReporter(Number(projectId)) && (
              <Button
                as={Link}
                href={`${base}/runs?open=new`}
                size="sm"
                color="primary"
                startContent={<Plus size={16} />}
              >
                {messages.newRun}
              </Button>
            )}
            <Button
              as={Link}
              href={`${base}/runs?open=export`}
              size="sm"
              variant="flat"
              startContent={<Download size={16} />}
            >
              {messages.exportRuns}
            </Button>
            <Button as={Link} href={`${base}/members`} size="sm" variant="flat" startContent={<Users size={16} />}>
              {messages.members}
            </Button>
            <Button as={Link} href={`${base}/settings`} size="sm" variant="flat" startContent={<Settings size={16} />}>
              {messages.settings}
            </Button>
          </>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={<Folder size={20} />} label={messages.folders} value={folderNum} />
        <StatCard icon={<Clipboard size={20} />} label={messages.testCases} value={caseNum} />
        <StatCard icon={<FlaskConical size={20} />} label={messages.testRuns} value={runNum} />
        {/* no card until the numbers are there: "-" means a project without cases */}
        {stats && (
          <StatCard
            icon={<Activity size={20} />}
            label={messages.passRate}
            value={passRate(stats.passedCases, stats.cases)}
            note={messages.ofCases
              .replace('{passed}', String(stats.passedCases))
              .replace('{total}', String(stats.cases))}
          >
            {stats.cases > 0 && (
              <Progress
                size="sm"
                color="success"
                className="mt-1"
                aria-label={messages.passRate}
                valueLabel={passRate(stats.passedCases, stats.cases)}
                value={stats.passedCases}
                maxValue={stats.cases}
              />
            )}
          </StatCard>
        )}
      </div>

      <Card shadow="none" className="mb-8 border border-divider">
        <CardBody className="p-5">
          <h2 className="font-semibold">{messages.progress}</h2>
          {progressCategories.length > 0 ? (
            <div className="h-72">
              <TestProgressBarChart
                progressSeries={progressSeries}
                progressCategories={progressCategories}
                theme={theme}
              />
            </div>
          ) : (
            isLoaded && nothing
          )}
        </CardBody>
      </Card>

      <h2 className="mb-3 text-lg font-semibold">{messages.testClassification}</h2>
      <div className="grid gap-4 lg:grid-cols-2">
        {[
          {
            name: messages.byType,
            chart: <TestTypesChart typesCounts={typesCounts} testTypeMessages={testTypeMessages} theme={theme} />,
          },
          {
            name: messages.byPriority,
            chart: (
              <TestPriorityChart priorityCounts={priorityCounts} priorityMessages={priorityMessages} theme={theme} />
            ),
          },
        ].map(({ name, chart }) => (
          <Card key={name} shadow="none" className="border border-divider">
            <CardBody className="p-5">
              <h3 className="mb-2 font-semibold">{name}</h3>
              {caseNum > 0 ? <div className="h-72">{chart}</div> : isLoaded && nothing}
            </CardBody>
          </Card>
        ))}
      </div>
    </div>
  );
}
