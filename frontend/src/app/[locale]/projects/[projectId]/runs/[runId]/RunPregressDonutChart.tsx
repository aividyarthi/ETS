import { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { testRunCaseStatus, RESULT_ORDER } from '@/config/selection';
import { RunStatusCountType } from '@/types/run';
import { TestRunCaseStatusMessages } from '@/types/status';
import { ChartDataType } from '@/types/chart';
const Chart = dynamic(() => import('react-apexcharts'), { ssr: false });

type Props = {
  statusCounts: RunStatusCountType[];
  testRunCaseStatusMessages: TestRunCaseStatusMessages;
  theme: string | undefined;
};

export default function RunProgressDounut({ statusCounts, testRunCaseStatusMessages, theme }: Props) {
  const [chartData, setChartData] = useState<ChartDataType>({
    series: [],
    options: {
      labels: [],
      colors: [],
    },
  });

  useEffect(() => {
    const updateChartDate = () => {
      if (statusCounts) {
        const series = RESULT_ORDER.map((index) => {
          const found = statusCounts.find((itr) => itr.status === index);
          return found ? found.count : 0;
        });

        const labels = RESULT_ORDER.map((i) => testRunCaseStatusMessages[testRunCaseStatus[i].uid]);
        const colors = RESULT_ORDER.map((i) => testRunCaseStatus[i].chartColor);
        const legend = {
          labels: {
            colors: testRunCaseStatus.map(() => {
              if (theme === 'light') {
                return 'black';
              } else {
                return 'white';
              }
            }),
          },
        };

        setChartData({
          series,
          options: { labels, colors, legend },
        });
      }
    };

    updateChartDate();
  }, [statusCounts, testRunCaseStatusMessages, theme]);

  return <Chart options={chartData.options} series={chartData.series} type="donut" width={'100%'} height={'100%'} />;
}
