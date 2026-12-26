import dynamic from 'next/dynamic';
import { useTheme } from 'next-themes';
import { chartColors } from '../../home/chartColors';
import { coverageColors } from '@/config/selection';
const Chart = dynamic(() => import('react-apexcharts'), { ssr: false });

type Props = { covered: number; total: number; percent: number; coveredLabel: string; notCoveredLabel: string };

/** The plan's cases against the project's live cases. */
export default function CoverageDonut({ covered, total, percent, coveredLabel, notCoveredLabel }: Props) {
  const { theme } = useTheme();
  const { text, card } = chartColors(theme);
  return (
    <Chart
      type="donut"
      width="100%"
      height="100%"
      series={[covered, Math.max(total - covered, 0)]}
      options={{
        labels: [coveredLabel, notCoveredLabel],
        colors: coverageColors,
        stroke: { colors: [card] },
        plotOptions: {
          pie: {
            donut: {
              labels: {
                show: true,
                name: { show: false },
                value: { color: text, offsetY: 8, formatter: String },
                total: { show: true, formatter: () => `${percent}%` },
              },
            },
          },
        },
        dataLabels: { enabled: false },
        legend: { position: 'bottom', labels: { colors: text } },
      }}
    />
  );
}
