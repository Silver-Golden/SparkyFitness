import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import type { ReactNode } from 'react';
import StressChart from '@/pages/Reports/StressChart';

jest.mock('react-i18next', () =>
  jest.requireActual('@/tests/mocks/reactI18next')
);
jest.mock('@/contexts/PreferencesContext', () => ({
  usePreferences: () => ({
    formatDateInUserTimezone: (value: string) => value,
    formatTime: (value: string) => value,
    timezone: 'UTC',
  }),
}));
jest.mock('@/hooks/useIsMounted', () => ({ useIsMounted: () => true }));
jest.mock('recharts', () => {
  const Passthrough = ({ children }: { children?: ReactNode }) => (
    <div>{children}</div>
  );
  return {
    ResponsiveContainer: Passthrough,
    BarChart: Passthrough,
    Bar: () => null,
    XAxis: () => null,
    YAxis: () => null,
    CartesianGrid: () => null,
    Tooltip: () => null,
    usePlotArea: () => undefined,
    useXAxisScale: () => undefined,
  };
});

it('discloses when readings are bucket averages', () => {
  render(
    <StressChart
      title="Stress"
      data={{
        aggregated: true,
        bucketMilliseconds: 60000,
        points: [{ time: '2026-01-01T00:00:00Z', stress_level: 25, count: 10 }],
      }}
    />
  );
  expect(
    screen.getByText('Showing averages in time buckets of 60 seconds.')
  ).toBeInTheDocument();
});
