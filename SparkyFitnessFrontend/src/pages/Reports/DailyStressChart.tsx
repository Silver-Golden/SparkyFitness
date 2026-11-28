import { useTranslation } from 'react-i18next';
import { format } from 'date-fns';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { addDays, dayToPickerDate } from '@workspace/shared';
import type { StressReportResponse } from '@workspace/shared';
import { YearBoundaryLines } from '@/components/YearBoundaryLines';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { usePreferences } from '@/contexts/PreferencesContext';
import { dateAxisPoints } from '@/utils/yearBoundaryLines';

interface DailyStressChartProps {
  data: NonNullable<StressReportResponse['daily']>;
}

const DailyStressChart = ({ data }: DailyStressChartProps) => {
  const { t } = useTranslation();
  const { formatDateInUserTimezone } = usePreferences();
  const chartData: Array<{
    date: string;
    timestamp: number;
    minimum: number | null;
    average: number | null;
    maximum: number | null;
    isolated: boolean;
  }> = [];
  for (const [index, point] of data.entries()) {
    const previous = data[index - 1];
    const next = data[index + 1];
    if (previous && addDays(previous.date, 1) < point.date) {
      const date = addDays(previous.date, 1);
      chartData.push({
        date,
        timestamp: dayToPickerDate(date).getTime(),
        minimum: null,
        average: null,
        maximum: null,
        isolated: false,
      });
    }
    chartData.push({
      ...point,
      timestamp: dayToPickerDate(point.date).getTime(),
      isolated:
        (!previous || addDays(previous.date, 1) !== point.date) &&
        (!next || addDays(point.date, 1) !== next.date),
    });
  }
  const formatDay = (value: string | number, pattern: string) =>
    formatDateInUserTimezone(
      format(new Date(Number(value)), 'yyyy-MM-dd'),
      pattern
    );
  const renderDot = ({
    cx,
    cy,
    stroke,
    payload,
  }: {
    cx?: number;
    cy?: number;
    stroke?: string;
    payload?: { isolated?: boolean };
  }) => {
    if (
      cx === undefined ||
      cy === undefined ||
      (data.length > 31 && !payload?.isolated)
    ) {
      return null;
    }
    return <circle cx={cx} cy={cy} r={3} fill={stroke} />;
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {t('reports.stressChart.dailyTitle', 'Daily Stress')}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ResponsiveContainer
          width="100%"
          height={300}
          minWidth={0}
          minHeight={0}
        >
          <LineChart
            data={chartData}
            margin={{ top: 5, right: 20, left: 10, bottom: 5 }}
          >
            <CartesianGrid strokeDasharray="3 3" />
            <YearBoundaryLines
              points={dateAxisPoints(data.map((point) => point.date))}
              mode="time"
            />
            <XAxis
              dataKey="timestamp"
              type="number"
              scale="time"
              domain={['dataMin', 'dataMax']}
              tickFormatter={(value: number) => formatDay(value, 'MMM dd')}
              minTickGap={24}
            />
            <YAxis />
            <Tooltip
              labelFormatter={(value) =>
                typeof value === 'string' || typeof value === 'number'
                  ? formatDay(value, 'MMM dd, yyyy')
                  : ''
              }
              formatter={(value) =>
                typeof value === 'number' ? Number(value.toFixed(1)) : value
              }
            />
            <Legend />
            <Line
              dataKey="maximum"
              name={t('reports.stressChart.peak', 'Peak stress')}
              stroke="#dc2626"
              strokeWidth={2}
              dot={renderDot}
              isAnimationActive={false}
            />
            <Line
              dataKey="average"
              name={t('reports.stressChart.average', 'Average stress')}
              stroke="#f97316"
              strokeWidth={2}
              dot={renderDot}
              isAnimationActive={false}
            />
            <Line
              dataKey="minimum"
              name={t('reports.stressChart.lowest', 'Lowest stress')}
              stroke="#2563eb"
              strokeWidth={2}
              dot={renderDot}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
};

export default DailyStressChart;
