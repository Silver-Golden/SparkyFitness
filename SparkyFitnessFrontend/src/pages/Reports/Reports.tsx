import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { format, parseISO, subYears } from 'date-fns';
import { useTranslation } from 'react-i18next';
import { FastingReport } from '@/pages/Reports/FastingReport';
import MedicationReports from '@/pages/Reports/MedicationReports';
import SymptomsReport from '@/pages/Symptoms/SymptomsReport';
import { usePreferences } from '@/contexts/PreferencesContext';
import { useActiveUser } from '@/contexts/ActiveUserContext';
import { useWebFeatures } from '@/hooks/Settings/useWebFeatures';
import { FeatureRoute } from '@/components/FeatureRoute';
import { withoutHiddenCategories } from '@workspace/shared';
import { useProfileQuery } from '@/hooks/Settings/useProfile';
import { useIsMobile } from '@/hooks/use-mobile';
import ZoomableChart from '@/components/ZoomableChart';
import ReportsControls from '@/pages/Reports/ReportsControls';
import WidgetGrid from '@/components/widgets/WidgetGrid';
import {
  generateReportsMeasurementsDefaultLayouts,
  useMeasurementChartWidgets,
} from '@/pages/Reports/MeasurementChartsGrid';
import {
  generateReportsNutrientsDefaultLayouts,
  isNutrientWidgetKey,
  nutrientKeyFromWidgetKey,
  useNutritionChartWidgets,
} from '@/pages/Reports/NutritionChartsGrid';
import ReportsTables, {
  type TableFilterValue,
} from '@/pages/Reports/ReportsTables';
import ExerciseReportsDashboard from '@/pages/Reports/ExerciseReportsDashboard';
import SleepReport from '@/pages/Reports/SleepReport';
import BodyBatteryCard from '@/pages/Reports/BodyBatteryCard';
import RespirationCard from '@/pages/Reports/RespirationCard';
import HeartRateAnalyticsCard from '@/pages/Reports/HeartRateAnalyticsCard';

import StressChart from '@/pages/Reports/StressChart';
import DailyStressChart from '@/pages/Reports/DailyStressChart';
import { debug, info } from '@/utils/logging';

import MoodChart from '@/pages/Reports/MoodChart';
import OralCareReport from '@/pages/Reports/OralCareReport';
import { useCustomNutrients } from '@/hooks/Foods/useCustomNutrients';
import { useMoodEntries } from '@/hooks/CheckIn/useMood';
import {
  useCalorieBalanceRange,
  useExerciseDashboardData,
  useRawStressData,
  useReportsData,
} from '@/hooks/Reports/useReports';
import { useFastingDataRange } from '@/hooks/Fasting/useFasting';
import {
  exportBodyMeasurements,
  exportCustomMeasurement,
  exportExerciseEntries,
  exportFoodDiary,
} from '@/utils/reportUtil';
import { ChartErrorBoundary } from '../Errors/ChartErrorFallback';
import { CustomCategoriesResponse } from '@workspace/shared';
import { useDailyGoalsRange } from '@/hooks/Goals/useGoals';
import { useSearchParams } from 'react-router-dom';
import { CompareReport } from '@/pages/Reports/Compare/CompareReport';
import { useReportHistory } from '@/hooks/Reports/useReportHistory';
import { useAuth } from '@/hooks/useAuth';

const Reports = () => {
  const { t } = useTranslation();
  const { activeUserId } = useActiveUser();
  const { user } = useAuth();
  const { data: profile } = useProfileQuery(activeUserId ?? undefined);
  const {
    formatDateInUserTimezone,
    timezone,
    loggingLevel,
    energyUnit,
    convertEnergy,
    convertWeight,
    convertMeasurement,
    weightUnit: defaultWeightUnit,
    measurementUnit: defaultMeasurementUnit,
    showNetCarbs,
    nutrientDisplayPreferences,
  } = usePreferences();
  const isMobile = useIsMobile();
  const platform = isMobile ? 'mobile' : 'desktop';

  // Suppress specific Recharts warning in hidden tabs
  useEffect(() => {
    const originalConsoleWarn = console.warn;
    console.warn = (...args: unknown[]) => {
      if (
        typeof args[0] === 'string' &&
        args[0].includes(
          'The width(-1) and height(-1) of chart should be greater than 0'
        )
      ) {
        return;
      }
      originalConsoleWarn(...args);
    };

    return () => {
      // Restore original console.warn on component unmount
      console.warn = originalConsoleWarn;
    };
  }, []);

  const [searchParams, setSearchParams] = useSearchParams();

  const [startDate, setStartDate] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('startDate')) return params.get('startDate')!;
    const date = new Date();
    date.setDate(date.getDate() - 14);
    return formatDateInUserTimezone(date, 'yyyy-MM-dd');
  });

  const [endDate, setEndDate] = useState(
    searchParams.get('endDate') ??
      formatDateInUserTimezone(new Date(), 'yyyy-MM-dd')
  );

  const [activeTab, setActiveTab] = useState(
    searchParams.get('tab') || 'charts'
  );

  const [selectedTable, setSelectedTable] = useState<TableFilterValue>('all');
  const profileKey = `${user?.id ?? ''}:${activeUserId ?? ''}`;
  const [historyState, setHistoryState] = useState<{
    profileKey: string;
    loading: boolean;
    notice: 'empty' | 'error' | 'long' | null;
  }>({ profileKey, loading: false, notice: null });
  if (historyState.profileKey !== profileKey) {
    setHistoryState({ profileKey, loading: false, notice: null });
  }
  const historyLoading =
    historyState.profileKey === profileKey && historyState.loading;
  const historyNotice =
    historyState.profileKey === profileKey ? historyState.notice : null;
  const historyRequest = useRef(0);
  const getReportHistory = useReportHistory();

  useLayoutEffect(() => {
    historyRequest.current += 1;
    return () => {
      historyRequest.current += 1;
    };
  }, [activeUserId, user?.id]);

  const cancelHistorySelection = () => {
    historyRequest.current += 1;
    setHistoryState({ profileKey, loading: false, notice: null });
  };

  const handleAllData = async (): Promise<boolean> => {
    if (!activeUserId) {
      return false;
    }
    const request = ++historyRequest.current;
    setHistoryState({ profileKey, loading: true, notice: null });
    try {
      const { earliestDate, today } = await getReportHistory(activeUserId);
      if (request !== historyRequest.current) {
        return false;
      }
      if (!earliestDate) {
        setHistoryState({ profileKey, loading: false, notice: 'empty' });
        return false;
      }
      setStartDate(earliestDate);
      setEndDate(today);
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.set('startDate', earliestDate);
        next.set('endDate', today);
        return next;
      });
      setHistoryState({
        profileKey,
        loading: false,
        notice:
          earliestDate < format(subYears(parseISO(today), 5), 'yyyy-MM-dd')
            ? 'long'
            : null,
      });
      return true;
    } catch {
      if (request === historyRequest.current) {
        setHistoryState({ profileKey, loading: false, notice: 'error' });
      }
      return false;
    }
  };

  const handleTabChange = (value: string) => {
    setActiveTab(value);
    setSearchParams((prev) => {
      prev.set('tab', value);
      return prev;
    });
  };

  const { data: customNutrients = [], isLoading: customNutrientsLoading } =
    useCustomNutrients();
  const { data: moodData = [], isLoading: moodLoading } = useMoodEntries(
    startDate,
    endDate
  );
  const {
    data: rawStressData,
    isLoading: stressLoading,
    isError: stressError,
  } = useRawStressData(
    activeUserId,
    startDate,
    endDate,
    timezone,
    activeTab === 'stress-analytics'
  );
  const { data: exerciseDashboardData, isLoading: dashboardLoading } =
    useExerciseDashboardData(startDate, endDate, activeUserId);
  const { data: fastingData = [], isLoading: fastingLoading } =
    useFastingDataRange(startDate, endDate);

  const { data: reportsData, isLoading: reportsLoading } = useReportsData(
    startDate,
    endDate,
    activeUserId
  );

  // Folded into `loading` below so the calorie chart never paints raw goals first and
  // then jumps once the balance lands.
  const { data: calorieBalanceByDate, isLoading: calorieBalanceLoading } =
    useCalorieBalanceRange(startDate, endDate, activeUserId);

  // Der globale Ladezustand
  const loading =
    !startDate ||
    !endDate ||
    customNutrientsLoading ||
    moodLoading ||
    dashboardLoading ||
    fastingLoading ||
    reportsLoading ||
    calorieBalanceLoading;

  const {
    nutritionData = [],
    tabularData = [],
    exerciseEntries = [],
    measurementData = [],
    customCategories: allCustomCategories = [],
    customMeasurementsData = [],
    sleepAnalyticsData = [],
    medications = [],
    medicationEntries = [],
    symptomEntries = [],
    injections = [],
    titrationSteps = [],
  } = reportsData || {};
  // The reproductive Health categories leave the charts and tables while
  // cycle is turned off (Settings > Features); their data is kept.
  const { hiddenCustomCategories } = useWebFeatures();
  const customCategories = useMemo(
    () => withoutHiddenCategories(allCustomCategories, hiddenCustomCategories),
    [allCustomCategories, hiddenCustomCategories]
  );
  // A table that is no longer listed falls back to all tables.
  const shownTable: TableFilterValue =
    selectedTable.startsWith('category:') &&
    !customCategories.some(
      (category) => `category:${category.id}` === selectedTable
    )
      ? 'all'
      : selectedTable;

  const { data: goalData } = useDailyGoalsRange(startDate, endDate, true, true);

  const measurementChartWidgets = useMeasurementChartWidgets({
    // Pass the raw (possibly undefined) value so the hook's stable
    // EMPTY_MEASUREMENTS fallback is used while loading. The destructured
    // `measurementData` above defaults to a fresh `[]` each render, which
    // would defeat that and re-compute every widget.
    measurementData: reportsData?.measurementData,
    targetWeightKg: profile?.target_weight
      ? Number(profile.target_weight)
      : null,
    startDate,
    endDate,
    customCategories,
    customMeasurementsData,
  });

  const legacyReportChartPref = nutrientDisplayPreferences.find(
    (p) => p.view_group === 'report_chart' && p.platform === platform
  );

  const nutritionReportWidgets = useNutritionChartWidgets({
    startDate,
    endDate,
    userId: activeUserId,
    nutritionData: reportsData?.nutritionData,
    customNutrients,
    goals: goalData,
    calorieBalanceByDate,
  });

  const defaultHiddenNutrientKeys = useMemo(() => {
    if (legacyReportChartPref?.visible_nutrients) {
      const visibleSet = new Set(legacyReportChartPref.visible_nutrients);
      return nutritionReportWidgets
        .map((w) => w.key)
        .filter((key) => {
          if (!isNutrientWidgetKey(key)) return false;
          const nutrientKey = nutrientKeyFromWidgetKey(key);
          return !visibleSet.has(nutrientKey);
        });
    }
    const defaultVisible = new Set(['calories', 'protein', 'carbs', 'fat']);
    return nutritionReportWidgets
      .map((w) => w.key)
      .filter((key) => {
        if (!isNutrientWidgetKey(key)) return false;
        const nutrientKey = nutrientKeyFromWidgetKey(key);
        return !defaultVisible.has(nutrientKey);
      });
  }, [legacyReportChartPref, nutritionReportWidgets]);

  const handleStartDateChange = (date: string) => {
    debug(loggingLevel, 'Reports: Start date change handler called:', {
      newDate: date,
      currentStartDate: startDate,
    });
    setStartDate(date);
    setSearchParams((prev) => {
      prev.set('startDate', date);
      return prev;
    });
  };

  const handleEndDateChange = (date: string) => {
    debug(loggingLevel, 'Reports: End date change handler called:', {
      newDate: date,
      currentEndDate: endDate,
    });
    setEndDate(date);
    setSearchParams((prev) => {
      prev.set('endDate', date);
      return prev;
    });
  };

  info(loggingLevel, 'Reports: Rendering reports component.');

  const renderActiveContent = () => {
    switch (activeTab) {
      case 'charts':
        return (
          <ChartErrorBoundary>
            <WidgetGrid
              pageKey="reports-nutrients"
              widgets={nutritionReportWidgets}
              generateDefaultLayouts={generateReportsNutrientsDefaultLayouts}
              defaultHidden={defaultHiddenNutrientKeys}
            />
          </ChartErrorBoundary>
        );
      case 'measurements':
        return (
          <div className="space-y-6">
            <ChartErrorBoundary>
              <WidgetGrid
                pageKey="reports-measurements"
                widgets={measurementChartWidgets}
                generateDefaultLayouts={
                  generateReportsMeasurementsDefaultLayouts
                }
              />
            </ChartErrorBoundary>
            <ChartErrorBoundary>
              <BodyBatteryCard
                categories={customCategories}
                measurementsData={customMeasurementsData}
              />
            </ChartErrorBoundary>
            <ChartErrorBoundary>
              <RespirationCard
                categories={customCategories}
                measurementsData={customMeasurementsData}
              />
            </ChartErrorBoundary>
          </div>
        );
      case 'heart-rate':
        return (
          <ChartErrorBoundary>
            <HeartRateAnalyticsCard
              key={`${profileKey}:${startDate}:${endDate}`}
              startDate={startDate}
              endDate={endDate}
              exerciseEntries={exerciseEntries}
              restingHeartRateData={measurementData.map((m) => ({
                date: m.entry_date,
                resting_heart_rate: m.resting_heart_rate ?? null,
              }))}
            />
          </ChartErrorBoundary>
        );
      case 'fasting':
        return (
          <ChartErrorBoundary>
            <FastingReport fastingData={fastingData} />
          </ChartErrorBoundary>
        );
      case 'oral-care':
        return (
          <ChartErrorBoundary>
            <OralCareReport startDate={startDate} endDate={endDate} />
          </ChartErrorBoundary>
        );
      case 'exercise-charts':
        return (
          <ChartErrorBoundary>
            <ExerciseReportsDashboard
              exerciseDashboardData={exerciseDashboardData}
              startDate={startDate}
              endDate={endDate}
            />
          </ChartErrorBoundary>
        );
      case 'sleep-analytics':
        return (
          <ChartErrorBoundary>
            <SleepReport startDate={startDate} endDate={endDate} />
          </ChartErrorBoundary>
        );
      case 'stress-analytics':
        return (
          <div className="space-y-6">
            <ChartErrorBoundary>
              {stressLoading ? (
                <p>
                  {t(
                    'reports.stressChart.loadingStressData',
                    'Loading stress data...'
                  )}
                </p>
              ) : stressError ? (
                <p>
                  {t(
                    'reports.failedToLoadStress',
                    'Failed to load stress data.'
                  )}
                </p>
              ) : rawStressData?.points.length ? (
                <>
                  <StressChart
                    title={t('reports.stressChartTitle', 'Raw Stress Levels')}
                    data={rawStressData}
                  />
                  {rawStressData.daily ? (
                    <DailyStressChart data={rawStressData.daily} />
                  ) : (
                    <p>
                      {t(
                        'reports.stressChart.dailyUnavailable',
                        'Daily stress trends are unavailable on this server.'
                      )}
                    </p>
                  )}
                </>
              ) : (
                <p>
                  {t('reports.noStressData', 'No raw stress data available.')}
                </p>
              )}
            </ChartErrorBoundary>
            <ChartErrorBoundary>
              {moodData?.length > 0 ? (
                <ZoomableChart
                  title={t('reports.moodChartTitle', 'Daily Mood')}
                >
                  <MoodChart
                    title={t('reports.moodChartTitle', 'Daily Mood')}
                    data={moodData}
                  />
                </ZoomableChart>
              ) : (
                <p>
                  {t('reports.noMoodData', 'No daily mood data available.')}
                </p>
              )}
            </ChartErrorBoundary>
          </div>
        );
      case 'table':
        return (
          <ChartErrorBoundary>
            <ReportsTables
              tabularData={tabularData}
              exerciseEntries={exerciseEntries}
              measurementData={measurementData}
              customCategories={customCategories}
              customMeasurementsData={customMeasurementsData}
              prData={exerciseDashboardData?.prData}
              selectedTable={shownTable}
              onSelectedTableChange={setSelectedTable}
              onExportFoodDiary={() =>
                exportFoodDiary({
                  loggingLevel,
                  tabularData,
                  energyUnit,
                  customNutrients,
                  startDate,
                  endDate,
                  formatDateInUserTimezone,
                  convertEnergy,
                  showNetCarbs,
                })
              }
              onExportBodyMeasurements={() =>
                exportBodyMeasurements({
                  loggingLevel,
                  startDate,
                  endDate,
                  measurementData,
                  defaultWeightUnit,
                  defaultMeasurementUnit,
                  formatDateInUserTimezone,
                  convertWeight,
                  convertMeasurement,
                })
              }
              onExportCustomMeasurements={(
                category: CustomCategoriesResponse
              ) =>
                exportCustomMeasurement({
                  loggingLevel,
                  startDate,
                  endDate,
                  category,
                  customMeasurementsData,
                  formatDateInUserTimezone,
                })
              }
              onExportExerciseEntries={() =>
                exportExerciseEntries({
                  loggingLevel,
                  energyUnit,
                  exerciseEntries,
                  startDate,
                  endDate,
                  formatDateInUserTimezone,
                  convertEnergy,
                  defaultWeightUnit,
                  convertWeight,
                })
              }
              customNutrients={customNutrients}
            />
          </ChartErrorBoundary>
        );
      case 'medications-reports':
        // Reached by address while Medications is off, it says so instead of
        // showing the report (the pill is gone; the tab and saved report
        // settings are kept).
        return (
          <FeatureRoute feature="medications">
            <ChartErrorBoundary>
              <MedicationReports
                startDate={startDate}
                endDate={endDate}
                nutritionData={nutritionData}
                tabularData={tabularData}
                exerciseEntries={exerciseEntries}
                measurementData={measurementData.map((m) => ({
                  entry_date: m.entry_date,
                  weight: m.weight ?? null,
                }))}
                customCategories={customCategories}
                customMeasurementsData={customMeasurementsData}
                sleepAnalyticsData={sleepAnalyticsData}
                medications={medications}
                medicationEntries={medicationEntries}
                symptomEntries={symptomEntries}
                injections={injections}
                titrationSteps={titrationSteps}
              />
            </ChartErrorBoundary>
          </FeatureRoute>
        );
      case 'symptoms-reports':
        return (
          <ChartErrorBoundary>
            <SymptomsReport startDate={startDate} endDate={endDate} />
          </ChartErrorBoundary>
        );
      default:
        return null;
    }
  };

  return (
    <div className="space-y-10">
      {startDate && endDate ? (
        <ReportsControls
          startDate={startDate}
          endDate={endDate}
          onStartDateChange={handleStartDateChange}
          onEndDateChange={handleEndDateChange}
          onAllData={handleAllData}
          onSelectionStart={cancelHistorySelection}
          allDataLoading={historyLoading}
          activeTab={activeTab}
          onTabChange={handleTabChange}
          showDateRange={activeTab !== 'compare'}
        />
      ) : (
        <div>
          {t('reports.loadingDateControls', 'Loading date controls...')}
        </div>
      )}
      {historyNotice && (
        <div
          role={historyNotice === 'error' ? 'alert' : 'status'}
          className="text-sm text-muted-foreground"
        >
          {historyNotice === 'empty'
            ? t('reports.allDataEmpty', 'No accessible report data was found.')
            : historyNotice === 'error'
              ? t(
                  'reports.allDataError',
                  'Could not find report history. Check your connection or server version and try again.'
                )
              : t(
                  'reports.allDataLong',
                  'Loading a history longer than five years may take longer. Custom measurements are sampled for large ranges.'
                )}
        </div>
      )}
      {activeTab === 'compare' ? (
        // Compare keeps its own range and queries, so it never waits on the other tabs.
        <div className="w-full animate-in fade-in duration-500">
          <ChartErrorBoundary>
            <CompareReport />
          </ChartErrorBoundary>
        </div>
      ) : loading ? (
        <div>{t('reports.loadingReports', 'Loading reports...')}</div>
      ) : (
        <div className="w-full animate-in fade-in duration-500">
          {renderActiveContent()}
        </div>
      )}
    </div>
  );
};

export default Reports;
