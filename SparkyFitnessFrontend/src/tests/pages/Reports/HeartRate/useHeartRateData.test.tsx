import { renderHook } from '@testing-library/react';
import { addDays, type HealthMetricSamples } from '@workspace/shared';
import { useHeartRateData } from '@/pages/Reports/HeartRate/useHeartRateData';
import { useHeartRateWindow } from '@/pages/Reports/HeartRate/useHeartRateWindow';
import {
  useHealthMetricSamples,
  useHeartRateReport,
} from '@/hooks/useGenericHealth';
import type { DailyExerciseEntry } from '@/types/reports';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (_key: string, defaultValue?: unknown) =>
      typeof defaultValue === 'string' ? defaultValue : _key,
  }),
}));
jest.mock('@/contexts/PreferencesContext', () => ({
  usePreferences: () => ({ timezone: 'UTC', timeFormat: '24h' }),
}));
jest.mock('@/contexts/ActiveUserContext', () => ({
  useActiveUser: () => ({ activeUserId: 'user-1' }),
}));
jest.mock('@/hooks/CheckIn/useSleep', () => ({
  useSleepEntriesQuery: () => ({ data: [] }),
}));
jest.mock('@/hooks/Settings/useHeartRateZones', () => {
  const shared = jest.requireActual('@workspace/shared');
  const resolved = shared.defaultHeartRateZones();
  return {
    useResolvedHeartRateZones: () => ({
      resolved,
      isDefault: true,
      displayZones: 5,
      bands: shared.heartRateDisplayBands(resolved.zones, 5),
    }),
  };
});
jest.mock('@/hooks/useGenericHealth', () => ({
  useHealthMetricSamples: jest.fn(),
  useHeartRateReport: jest.fn(),
  useDailyHealthMetrics: () => ({ data: [] }),
}));

const DAY = '2026-10-28';

/** One stored row per source, as GET /generic-health/samples returns them. */
const row = (
  source: string,
  samples: Array<{ t: string; bpm: number; ex?: string }>
): HealthMetricSamples =>
  ({
    id: `hms-${source}`,
    user_id: 'user-1',
    metric: 'heart_rate',
    entry_date: DAY,
    source_provider: source,
    device_name: null,
    samples,
  }) as unknown as HealthMetricSamples;

const render = (
  rows: HealthMetricSamples[],
  exerciseEntries: DailyExerciseEntry[] = [],
  startDate = DAY,
  endDate = DAY
) => {
  const grouped = new Map<
    string,
    { date: string; sum: number; count: number; min: number; max: number }
  >();
  const matched = new Set<string>();
  const workoutIds = new Set(exerciseEntries.map((workout) => workout.id));
  for (const bucket of rows) {
    if (bucket.metric !== 'heart_rate') {
      continue;
    }
    for (const sample of bucket.samples) {
      if (sample.bpm <= 0 || !sample.t || Number.isNaN(Date.parse(sample.t))) {
        continue;
      }
      const daily = grouped.get(bucket.entry_date) ?? {
        date: bucket.entry_date,
        sum: 0,
        count: 0,
        min: sample.bpm,
        max: sample.bpm,
      };
      daily.sum += sample.bpm;
      daily.count++;
      daily.min = Math.min(daily.min, sample.bpm);
      daily.max = Math.max(daily.max, sample.bpm);
      grouped.set(bucket.entry_date, daily);
      if (sample.ex && workoutIds.has(sample.ex)) {
        matched.add(sample.ex);
      }
    }
  }
  jest.mocked(useHeartRateReport).mockReturnValue({
    data: {
      days: [...grouped.values()],
      matchedWorkoutIds: [...matched],
      workoutSampleDays: {},
    },
  } as unknown as ReturnType<typeof useHeartRateReport>);
  jest.mocked(useHealthMetricSamples).mockReturnValue({
    data: rows,
  } as unknown as ReturnType<typeof useHealthMetricSamples>);
  return renderHook(() =>
    useHeartRateData(
      {
        startDate,
        endDate,
        exerciseEntries,
        restingHeartRateData: [],
      },
      useHeartRateWindow(startDate, endDate)
    )
  ).result.current;
};

describe('useHeartRateData with several sources on one day', () => {
  it('charts the readings of every row for the day, not only the first', () => {
    const data = render([
      row('garmin', [{ t: `${DAY}T08:00:00Z`, bpm: 60 }]),
      row('xiaomi', [
        { t: `${DAY}T07:00:00Z`, bpm: 55 },
        { t: `${DAY}T09:00:00Z`, bpm: 65 },
      ]),
    ]);

    expect(data.daySamples.map((s) => [s.t, s.bpm])).toEqual([
      [`${DAY}T07:00:00Z`, 55],
      [`${DAY}T08:00:00Z`, 60],
      [`${DAY}T09:00:00Z`, 65],
    ]);
  });

  it('finds a workout whose heart rate is stored in a later row of the day', () => {
    const workout = {
      id: 'entry-1',
      entry_date: DAY,
      entry_time: '18:00',
      duration_minutes: 30,
      exercise_name: 'Run',
      exercises: { name: 'Run' },
    } as unknown as DailyExerciseEntry;

    const data = render(
      [
        row('xiaomi', [{ t: `${DAY}T08:00:00Z`, bpm: 60 }]),
        row('manual', [{ t: `${DAY}T18:10:00Z`, bpm: 150, ex: 'entry-1' }]),
      ],
      [workout]
    );

    expect(data.relevantWorkouts.map((w) => w.id)).toEqual(['entry-1']);
  });

  it('weights the period average by readings, not days', () => {
    const data = render(
      [
        row('first', [
          { t: `${DAY}T08:00:00Z`, bpm: 60 },
          { t: `${DAY}T09:00:00Z`, bpm: 60 },
        ]),
        {
          ...row('second', [{ t: '2026-10-29T08:00:00Z', bpm: 120 }]),
          entry_date: '2026-10-29',
        },
      ],
      [],
      DAY,
      '2026-10-29'
    );
    expect(data.activeRangeStats.avgBpm).toBe(80);
    expect(data.activeRangeStats.maxBpm).toBe(120);
    expect(data.dailyAveragePoints.map((point) => point.bpm)).toEqual([
      60, 120,
    ]);
  });

  it('keeps all daily averages and workout matches across a 20-year range', () => {
    const start = '2006-11-28';
    const days = Array.from({ length: 7306 }, (_, index) =>
      addDays(start, index)
    );
    const exercise = {
      id: 'run',
      name: 'Run',
      category: null,
      images: null,
      primary_muscles: null,
      secondary_muscles: null,
      equipment: null,
      instructions: null,
      force: null,
      level: null,
      mechanic: null,
    };
    const rows: HealthMetricSamples[] = days.map((day, index) => ({
      id: `row-${index}`,
      user_id: 'user-1',
      metric: 'heart_rate',
      entry_date: day,
      source_provider: 'test',
      device_name: null,
      created_at: null,
      updated_at: null,
      samples: [{ t: `${day}T08:00:00Z`, bpm: 120, ex: `entry-${index}` }],
    }));
    const workouts: DailyExerciseEntry[] = days.map((day, index) => ({
      id: `entry-${index}`,
      entry_date: day,
      entry_time: '08:00',
      duration_minutes: 30,
      calories_burned: 100,
      exercises: exercise,
      sets: [],
    }));

    const data = render(rows, workouts, start, days[days.length - 1]);
    expect(data.relevantWorkouts).toHaveLength(7306);
    expect(data.rangeChartPoints).toHaveLength(7306);
    expect(data.rangeChartPoints[0]?.bpm).toBe(120);
    expect(data.rangeChartPoints[7305]?.date).toBe(days[7305]);
    expect(data.detailedPoints).toHaveLength(0);
    expect(jest.mocked(useHealthMetricSamples)).toHaveBeenLastCalledWith(
      'heart_rate',
      days[7305],
      days[7305],
      'user-1'
    );
  });
});
