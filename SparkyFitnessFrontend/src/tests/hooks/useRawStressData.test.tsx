import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { fetchStressReport } from '@/api/Health/genericHealthService';
import { useRawStressData } from '@/hooks/Reports/useReports';

jest.mock('@/api/Health/genericHealthService', () => ({
  fetchStressReport: jest.fn(),
}));
jest.mock('react-i18next', () =>
  jest.requireActual('@/tests/mocks/reactI18next')
);

it('requests the selected range and timezone only when the stress tab is active', async () => {
  jest.mocked(fetchStressReport).mockResolvedValue({
    aggregated: false,
    bucketMilliseconds: null,
    points: [],
  });
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const { result, rerender } = renderHook(
    ({ end, enabled }) =>
      useRawStressData('user', '2026-01-01', end, 'Europe/Dublin', enabled),
    { wrapper, initialProps: { end: '2026-01-07', enabled: false } }
  );
  expect(fetchStressReport).not.toHaveBeenCalled();
  rerender({ end: '2026-01-07', enabled: true });
  await waitFor(() => expect(result.current.isSuccess).toBe(true));
  expect(fetchStressReport).toHaveBeenLastCalledWith(
    '2026-01-01',
    '2026-01-07',
    'Europe/Dublin',
    'user'
  );
  rerender({ end: '2026-01-02', enabled: true });
  await waitFor(() =>
    expect(fetchStressReport).toHaveBeenLastCalledWith(
      '2026-01-01',
      '2026-01-02',
      'Europe/Dublin',
      'user'
    )
  );
});
