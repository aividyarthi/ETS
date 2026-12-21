import dynamic from 'next/dynamic';
import { useTheme } from 'next-themes';
const Chart = dynamic(() => import('react-apexcharts'), { ssr: false });

type Props = { covered: number; total: number; coveredLabel: string; notCoveredLabel: string };

/** The plan's cases against the project's live cases. */
export default function CoverageDonut({ covered, total, coveredLabel, notCoveredLabel }: Props) {
  const { theme } = useTheme();
  const textColor = theme === 'light' ? 'black' : 'white';
  return (
    <Chart
      type="donut"
      width="100%"
      height="100%"
      series={[covered, Math.max(total - covered, 0)]}
      options={{
        labels: [coveredLabel, notCoveredLabel],
        colors: ['#6ea56c', '#d4d4d8'],
        dataLabels: { enabled: false }, // the sentence below gives the percentage
        legend: { position: 'bottom', labels: { colors: [textColor, textColor] } },
      }}
    />
  );
}
