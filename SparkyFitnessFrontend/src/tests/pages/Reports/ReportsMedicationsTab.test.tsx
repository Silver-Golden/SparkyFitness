import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import '@testing-library/jest-dom';
import { MemoryRouter, useLocation } from 'react-router-dom';
import Reports from '@/pages/Reports/Reports';
import type { StressReportResponse } from '@workspace/shared';
import {
  setWebFeatureChoices,
  setWebFeatureOn,
} from '@/tests/mocks/webFeatures';

jest.mock('react-i18next', () =>
  jest.requireActual('@/tests/mocks/reactI18next')
);
jest.mock(
  '@/hooks/Settings/useFeatureChoices',
  () => jest.requireActual('@/tests/mocks/webFeatures').featureChoicesModule
);
jest.mock(
  '@/hooks/useCycle',
  () => jest.requireActual('@/tests/mocks/webFeatures').cycleModule
);
let mockActingOnBehalf = false;
let mockActiveUserId = 'user-1';
const mockGetReportHistory = jest.fn();
jest.mock('@/api/Reports/reportsService', () => ({
  getReportHistory: (...args: unknown[]) => mockGetReportHistory(...args),
}));
jest.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'user-1' } }),
}));
jest.mock('@/contexts/ActiveUserContext', () => ({
  useActiveUser: () => ({
    activeUserId: mockActiveUserId,
    isActingOnBehalf: mockActingOnBehalf,
  }),
}));
jest.mock('@/contexts/PreferencesContext', () => ({
  usePreferences: () => ({
    formatDateInUserTimezone: () => '2026-11-01',
    timezone: 'Europe/Dublin',
    loggingLevel: 'ERROR',
    energyUnit: 'kcal',
    convertEnergy: (value: number) => value,
    convertWeight: (value: number) => value,
    convertMeasurement: (value: number) => value,
    weightUnit: 'kg',
    measurementUnit: 'cm',
    showNetCarbs: false,
    nutrientDisplayPreferences: [],
  }),
}));

// Data hooks: everything loaded and empty.
const mockLoaded = () => ({ data: [], isLoading: false });
const mockRawStressData = jest.fn(
  (
    _userId: string | null,
    _startDate: string,
    _endDate: string,
    _timezone: string,
    _enabled: boolean
  ): {
    data: StressReportResponse | undefined;
    isLoading: boolean;
    isError: boolean;
  } => ({ data: undefined, isLoading: false, isError: false })
);
jest.mock('@/hooks/Settings/useProfile', () => ({
  useProfileQuery: () => ({ data: undefined }),
}));
jest.mock('@/hooks/Foods/useCustomNutrients', () => ({
  useCustomNutrients: () => mockLoaded(),
}));
jest.mock('@/hooks/CheckIn/useMood', () => ({
  useMoodEntries: () => mockLoaded(),
}));
jest.mock('@/hooks/Reports/useReports', () => ({
  useCalorieBalanceRange: () => ({ data: undefined, isLoading: false }),
  useExerciseDashboardData: () => ({ data: undefined, isLoading: false }),
  useRawStressData: (
    userId: string | null,
    startDate: string,
    endDate: string,
    timezone: string,
    enabled: boolean
  ) => mockRawStressData(userId, startDate, endDate, timezone, enabled),
  useReportsData: () => ({ data: {}, isLoading: false }),
}));
jest.mock('@/hooks/Fasting/useFasting', () => ({
  useFastingDataRange: () => mockLoaded(),
}));
jest.mock('@/hooks/Goals/useGoals', () => ({
  useDailyGoalsRange: () => ({ data: undefined }),
}));
jest.mock('@/pages/Reports/MeasurementChartsGrid', () => ({
  generateReportsMeasurementsDefaultLayouts: () => ({}),
  useMeasurementChartWidgets: () => [],
}));
jest.mock('@/pages/Reports/NutritionChartsGrid', () => ({
  generateReportsNutrientsDefaultLayouts: () => ({}),
  isNutrientWidgetKey: () => false,
  nutrientKeyFromWidgetKey: (key: string) => key,
  useNutritionChartWidgets: () => [],
}));

// Only the Medications report matters here; the other reports are stand-ins.
jest.mock('@/pages/Reports/MedicationReports', () => ({
  __esModule: true,
  default: () => <p>Medication report</p>,
}));
jest.mock('@/components/ui/DateRangeWithPresets', () => ({
  DateRangePickerWithPresets: ({
    onAllData,
    onSelectionStart,
    onStartDateChange,
    onEndDateChange,
    allDataLoading,
  }: {
    onAllData: () => Promise<boolean>;
    onSelectionStart: () => void;
    onStartDateChange: (day: string) => void;
    onEndDateChange: (day: string) => void;
    allDataLoading: boolean;
  }) => (
    <>
      <button disabled={allDataLoading} onClick={() => void onAllData()}>
        All Data
      </button>
      <button onClick={onSelectionStart}>Other range</button>
      <button
        onClick={() => {
          onStartDateChange('2026-10-25');
          onEndDateChange('2026-10-31');
        }}
      >
        Select stress range
      </button>
    </>
  ),
}));
jest.mock('@/pages/Reports/FastingReport', () => ({
  FastingReport: () => null,
}));
jest.mock('@/pages/Symptoms/SymptomsReport', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/components/ZoomableChart', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/components/widgets/WidgetGrid', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/pages/Reports/ReportsTables', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/pages/Reports/ExerciseReportsDashboard', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/pages/Reports/SleepReport', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/pages/Reports/BodyBatteryCard', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/pages/Reports/RespirationCard', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/pages/Reports/GlucoseCard', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/pages/Reports/HeartRateAnalyticsCard', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/pages/Reports/StressChart', () => ({
  __esModule: true,
  default: () => <p>Raw stress chart</p>,
}));
jest.mock('@/pages/Reports/DailyStressChart', () => ({
  __esModule: true,
  default: () => <p>Daily stress chart</p>,
}));
jest.mock('@/pages/Reports/MoodChart', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/pages/Reports/OralCareReport', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/pages/Reports/CustomCategoryReport', () => ({
  CustomCategoryReport: () => null,
}));
jest.mock('@/pages/Reports/Compare/CompareReport', () => ({
  CompareReport: () => null,
}));
jest.mock('@/utils/reportUtil', () => ({}));

function CurrentSearch() {
  return <p data-testid="search">{useLocation().search}</p>;
}

function renderReports() {
  return render(
    <MemoryRouter initialEntries={['/reports?tab=medications-reports']}>
      <Reports />
      <CurrentSearch />
    </MemoryRouter>
  );
}

describe('Reports > Medications by address', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRawStressData.mockImplementation(() => ({
      data: undefined,
      isLoading: false,
      isError: false,
    }));
    mockActingOnBehalf = false;
    mockActiveUserId = 'user-1';
    setWebFeatureChoices({});
  });

  it('passes selected dates and active tab to the stress query', () => {
    renderReports();
    fireEvent.click(
      screen.getByRole('button', { name: 'Select stress range' })
    );
    expect(mockRawStressData).toHaveBeenLastCalledWith(
      'user-1',
      '2026-10-25',
      '2026-10-31',
      'Europe/Dublin',
      false
    );
    fireEvent.click(screen.getByRole('button', { name: /^stress$/i }));
    expect(mockRawStressData).toHaveBeenLastCalledWith(
      'user-1',
      '2026-10-25',
      '2026-10-31',
      'Europe/Dublin',
      true
    );
  });

  it('shows the daily stress chart with the raw chart', () => {
    mockRawStressData.mockReturnValue({
      data: {
        aggregated: false,
        bucketMilliseconds: null,
        points: [{ time: '2026-01-01T00:00:00Z', stress_level: 5, count: 1 }],
        daily: [
          { date: '2026-01-01', minimum: 5, average: 5, maximum: 5, count: 1 },
        ],
      },
      isLoading: false,
      isError: false,
    });
    renderReports();
    fireEvent.click(screen.getByRole('button', { name: /^stress$/i }));
    expect(screen.getByText('Raw stress chart')).toBeInTheDocument();
    expect(screen.getByText('Daily stress chart')).toBeInTheDocument();
  });

  describe('All Data selection', () => {
    beforeEach(() => {
      jest.clearAllMocks();
      mockActiveUserId = 'user-1';
      setWebFeatureChoices({});
    });

    it('updates both URL endpoints and warns for a long history', async () => {
      mockGetReportHistory.mockResolvedValue({
        earliestDate: '2006-11-27',
        today: '2026-11-28',
      });
      renderReports();
      fireEvent.click(screen.getByRole('button', { name: 'All Data' }));
      await waitFor(() =>
        expect(screen.getByTestId('search')).toHaveTextContent(
          'startDate=2006-11-27&endDate=2026-11-28'
        )
      );
      expect(screen.getByRole('status')).toHaveTextContent(
        'longer than five years'
      );
    });

    it.each([
      [
        'empty',
        () => Promise.resolve({ earliestDate: null, today: '2026-11-28' }),
        'No accessible report data',
      ],
      [
        'failure',
        () => Promise.reject(new Error('unavailable')),
        'Could not find report history',
      ],
    ])('keeps the range on %s', async (_label, result, message) => {
      mockGetReportHistory.mockImplementation(result);
      renderReports();
      fireEvent.click(screen.getByRole('button', { name: 'All Data' }));
      expect(await screen.findByText(new RegExp(message))).toBeInTheDocument();
      expect(screen.getByTestId('search')).not.toHaveTextContent('startDate=');
    });

    it('ignores a response after the profile changes', async () => {
      let resolve: (value: {
        earliestDate: string;
        today: string;
      }) => void = () => {};
      mockGetReportHistory.mockImplementation(
        () =>
          new Promise((done) => {
            resolve = done;
          })
      );
      const { rerender } = renderReports();
      fireEvent.click(screen.getByRole('button', { name: 'All Data' }));
      mockActiveUserId = 'user-2';
      rerender(
        <MemoryRouter initialEntries={['/reports?tab=medications-reports']}>
          <Reports />
          <CurrentSearch />
        </MemoryRouter>
      );
      await act(async () =>
        resolve({ earliestDate: '2006-11-27', today: '2026-11-28' })
      );
      expect(screen.getByTestId('search')).not.toHaveTextContent('startDate=');
      mockActiveUserId = 'user-1';
      rerender(
        <MemoryRouter initialEntries={['/reports?tab=medications-reports']}>
          <Reports />
          <CurrentSearch />
        </MemoryRouter>
      );
      expect(screen.getByRole('button', { name: 'All Data' })).toBeEnabled();
    });

    it('ignores a response after another range is selected', async () => {
      let resolve: (value: {
        earliestDate: string;
        today: string;
      }) => void = () => {};
      mockGetReportHistory.mockImplementation(
        () =>
          new Promise((done) => {
            resolve = done;
          })
      );
      renderReports();
      fireEvent.click(screen.getByRole('button', { name: 'All Data' }));
      fireEvent.click(screen.getByRole('button', { name: 'Other range' }));
      await act(async () =>
        resolve({ earliestDate: '2006-11-27', today: '2026-11-28' })
      );
      expect(screen.getByTestId('search')).not.toHaveTextContent('startDate=');
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
    });

    it.each([
      ['2021-11-28', false],
      ['2021-11-27', true],
    ])(
      'warns only when %s is more than five calendar years ago',
      async (earliestDate, warn) => {
        mockGetReportHistory.mockResolvedValue({
          earliestDate,
          today: '2026-11-28',
        });
        renderReports();
        fireEvent.click(screen.getByRole('button', { name: 'All Data' }));
        await waitFor(() =>
          expect(screen.getByTestId('search')).toHaveTextContent(
            `startDate=${earliestDate}`
          )
        );
        expect(Boolean(screen.queryByText(/longer than five years/))).toBe(
          warn
        );
      }
    );
  });

  it('shows the report while medications is on or its choice is loading, not while it is off', () => {
    const { unmount } = renderReports();
    expect(screen.getByText('Medication report')).toBeInTheDocument();
    unmount();

    setWebFeatureChoices(undefined);
    const loading = renderReports();
    expect(screen.getByText('Medication report')).toBeInTheDocument();
    loading.unmount();

    setWebFeatureChoices({ medications: false });
    renderReports();
    expect(screen.queryByText('Medication report')).not.toBeInTheDocument();
  });

  it('says medications is off instead of the report, and keeps the tab', () => {
    setWebFeatureChoices({ medications: false });
    renderReports();
    expect(screen.queryByText('Medication report')).not.toBeInTheDocument();
    expect(screen.getByText('Medications is turned off')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open Features' })).toHaveAttribute(
      'href',
      '/settings?section=features'
    );
    expect(screen.getByTestId('search')).toHaveTextContent(
      'tab=medications-reports'
    );
    fireEvent.click(screen.getByRole('button', { name: 'Turn on' }));
    expect(setWebFeatureOn).toHaveBeenCalledWith('medications', true);
  });

  it("shows the report to someone acting for the owner, whatever the owner's choice", () => {
    setWebFeatureChoices({ medications: false });
    const owner = renderReports();
    expect(screen.queryByText('Medication report')).not.toBeInTheDocument();
    owner.unmount();

    mockActingOnBehalf = true;
    renderReports();
    expect(screen.getByText('Medication report')).toBeInTheDocument();
  });
});
