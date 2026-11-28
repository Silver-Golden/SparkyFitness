import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import type { ReactNode } from 'react';
import DailyStressChart from '@/pages/Reports/DailyStressChart';
import { addDays } from '@workspace/shared';

jest.mock('react-i18next', () =>
  jest.requireActual('@/tests/mocks/reactI18next')
);
jest.mock('@/contexts/PreferencesContext', () => ({
  usePreferences: () => ({
    formatDateInUserTimezone: (value: string) => value,
  }),
}));
jest.mock('@/components/YearBoundaryLines', () => ({
  YearBoundaryLines: () => <div data-testid="year-boundaries" />,
}));
jest.mock('recharts', () => ({
  ResponsiveContainer: ({ children }: { children?: ReactNode }) => (
    <div>{children}</div>
  ),
  LineChart: ({ children, data }: { children?: ReactNode; data: unknown }) => (
    <div data-testid="chart" data-points={JSON.stringify(data)}>
      {children}
    </div>
  ),
  Line: ({
    dataKey,
    name,
    dot,
  }: {
    dataKey: string;
    name: string;
    dot: (props: {
      cx: number;
      cy: number;
      stroke: string;
      payload: { isolated: boolean };
    }) => ReactNode;
  }) => (
    <div data-testid={`line-${dataKey}`}>
      {name}
      {dot({
        cx: 5,
        cy: 5,
        stroke: '#000',
        payload: { isolated: true },
      })}
    </div>
  ),
  XAxis: () => null,
  YAxis: () => null,
  CartesianGrid: () => null,
  Tooltip: () => null,
  Legend: () => null,
}));

it('plots the three daily series and leaves gaps for days without readings', () => {
  render(
    <DailyStressChart
      data={[
        {
          date: '2025-12-31',
          minimum: 5,
          average: 40,
          maximum: 100,
          count: 10,
        },
        { date: '2026-01-02', minimum: 10, average: 50, maximum: 90, count: 5 },
      ]}
    />
  );
  expect(screen.getByText('Daily Stress')).toBeInTheDocument();
  expect(screen.getByTestId('line-maximum')).toHaveTextContent('Peak stress');
  expect(screen.getByTestId('line-average')).toHaveTextContent(
    'Average stress'
  );
  expect(screen.getByTestId('line-minimum')).toHaveTextContent('Lowest stress');
  expect(screen.getByTestId('year-boundaries')).toBeInTheDocument();
  const points: Array<{ date: string; minimum: number | null }> = JSON.parse(
    screen.getByTestId('chart').getAttribute('data-points') ?? '[]'
  );
  expect(points.map(({ date, minimum }) => ({ date, minimum }))).toEqual([
    { date: '2025-12-31', minimum: 5 },
    { date: '2026-01-01', minimum: null },
    { date: '2026-01-02', minimum: 10 },
  ]);
});

it('shows dots for a single day', () => {
  render(
    <DailyStressChart
      data={[
        {
          date: '2026-01-01',
          minimum: 5,
          average: 40,
          maximum: 100,
          count: 10,
        },
      ]}
    />
  );
  expect(
    screen.getByTestId('line-maximum').querySelector('circle')
  ).not.toBeNull();
});

it('marks isolated days even in long ranges', () => {
  const data = Array.from({ length: 32 }, (_, index) => ({
    date: addDays('2026-01-01', index * 2),
    minimum: 5,
    average: 40,
    maximum: 100,
    count: 10,
  }));
  render(<DailyStressChart data={data} />);
  expect(
    screen.getByTestId('line-maximum').querySelector('circle')
  ).not.toBeNull();
});
