import React, { useState } from 'react';
import { usePreferences } from '@/contexts/PreferencesContext';
import { Button } from '@/components/ui/button';
import { Dumbbell } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import WorkoutHeartRateItem from './WorkoutHeartRateItem';
import type { HeartRateChartTheme } from './useHeartRateChartTheme';
import type { HeartRateData } from './useHeartRateData';
import type { HeartRateWindow } from './useHeartRateWindow';

const WORKOUTS_PER_PAGE = 20;

interface HeartRateWorkoutsSectionProps {
  heartRateWindow: Pick<HeartRateWindow, 'setDayWindow'>;
  data: Pick<HeartRateData, 'relevantWorkouts' | 'workoutSampleDays'>;
  chartTheme: HeartRateChartTheme;
  workoutFilter: string;
  setWorkoutFilter: (id: string) => void;
  displayedWorkouts: HeartRateData['relevantWorkouts'];
}

const HeartRateWorkoutsSection: React.FC<HeartRateWorkoutsSectionProps> = ({
  heartRateWindow,
  data,
  chartTheme,
  workoutFilter,
  setWorkoutFilter,
  displayedWorkouts,
}) => {
  const { t } = useTranslation();
  const { formatDateInUserTimezone, dateFormat, timezone } = usePreferences();
  const { setDayWindow } = heartRateWindow;
  const { relevantWorkouts, workoutSampleDays } = data;
  const [page, setPage] = useState(0);
  const lastPage = Math.max(
    0,
    Math.ceil(relevantWorkouts.length / WORKOUTS_PER_PAGE) - 1
  );
  const currentPage = Math.min(page, lastPage);
  const start = currentPage * WORKOUTS_PER_PAGE;
  // Every item starts multiple requests and renders its own chart.
  // Paginate the cards so long histories stay usable without dropping workouts.
  const pageWorkouts = relevantWorkouts.slice(start, start + WORKOUTS_PER_PAGE);
  const visibleWorkouts =
    workoutFilter === 'all' ? pageWorkouts : displayedWorkouts;
  const changePage = (nextPage: number) => {
    setPage(Math.max(0, Math.min(lastPage, nextPage)));
    setWorkoutFilter('all');
  };

  return (
    <div className="space-y-6 border-t border-border/60 pt-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-foreground">
            {t(
              'heartRate.workoutsSectionTitle',
              'Exercise & Workout Heart Rate'
            )}
          </h2>
          <p className="text-xs text-muted-foreground">
            {t(
              'heartRate.workoutsSectionSub',
              'Cardiovascular response, active zone minutes, and intensity distribution'
            )}
          </p>
        </div>

        {/* Exercise Filter Dropdown: "All Workouts" as default */}
        {relevantWorkouts.length > 0 && (
          <div className="flex items-center gap-2 bg-muted/60 border border-border px-3 py-1.5 rounded-lg text-xs self-start sm:self-auto">
            <Dumbbell className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
            <span className="font-semibold text-foreground text-xs">
              {t('heartRate.filter', 'Filter')}:
            </span>
            <select
              value={workoutFilter}
              onChange={(e) => {
                const id = e.target.value;
                setWorkoutFilter(id);
                const picked = relevantWorkouts.find((w) => w.id === id);
                const day = String(picked?.entry_date || '').slice(0, 10);
                if (day) setDayWindow({ start: day, end: day });
              }}
              className="bg-transparent border-none text-xs text-foreground font-semibold focus:outline-none cursor-pointer pr-1"
            >
              <option
                value="all"
                className="bg-popover text-popover-foreground font-semibold"
              >
                {t('heartRate.allWorkoutsOption', 'All Workouts ({{count}})', {
                  count: relevantWorkouts.length,
                })}
              </option>
              {pageWorkouts.map((w) => {
                const formattedD = w.entry_date
                  ? formatDateInUserTimezone(w.entry_date, dateFormat)
                  : '';
                const name =
                  w.exercises?.name ||
                  (typeof w['exercise_name'] === 'string'
                    ? w['exercise_name']
                    : 'Workout');
                const hrInfo = w['avg_heart_rate']
                  ? ` (${w['avg_heart_rate']} bpm)`
                  : '';
                return (
                  <option
                    key={w.id}
                    value={w.id}
                    className="bg-popover text-popover-foreground"
                  >
                    {formattedD ? `${formattedD} · ` : ''}
                    {name}
                    {hrInfo}
                  </option>
                );
              })}
            </select>
          </div>
        )}
      </div>

      {lastPage > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm text-muted-foreground" role="status">
            {t(
              'heartRate.workoutPage',
              'Showing {{start}}–{{end}} of {{count}} workouts',
              {
                start: start + 1,
                end: start + pageWorkouts.length,
                count: relevantWorkouts.length,
              }
            )}
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={currentPage === 0}
              onClick={() => changePage(currentPage - 1)}
            >
              {t('common.previous', 'Previous')}
            </Button>
            <label className="text-sm">
              {t('heartRate.workoutPageNumber', 'Page')}
              <input
                key={currentPage}
                type="number"
                min={1}
                max={lastPage + 1}
                defaultValue={currentPage + 1}
                onBlur={(event) => {
                  if (Number.isFinite(event.currentTarget.valueAsNumber)) {
                    const nextPage = Math.max(
                      0,
                      Math.min(
                        lastPage,
                        Math.trunc(event.currentTarget.valueAsNumber) - 1
                      )
                    );
                    event.currentTarget.value = String(nextPage + 1);
                    changePage(nextPage);
                  } else {
                    event.currentTarget.value = String(currentPage + 1);
                  }
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.currentTarget.blur();
                  }
                }}
                className="ml-2 w-16 rounded border bg-background px-2 py-1"
              />
              {' / '}
              {lastPage + 1}
            </label>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={currentPage === lastPage}
              onClick={() => changePage(currentPage + 1)}
            >
              {t('common.next', 'Next')}
            </Button>
          </div>
        </div>
      )}

      {/* List of Workouts rendered one below another */}
      {displayedWorkouts.length > 0 ? (
        <div className="space-y-6">
          {visibleWorkouts.map((w) => (
            <WorkoutHeartRateItem
              key={w.id}
              workout={w}
              sampleDays={workoutSampleDays[w.id] ?? []}
              chartTheme={chartTheme}
              timezone={timezone}
            />
          ))}
        </div>
      ) : (
        /* Empty state when no workouts exist in range */
        <div className="p-8 text-center bg-muted/20 border border-border rounded-xl space-y-2">
          <Dumbbell className="w-8 h-8 text-muted-foreground mx-auto opacity-50" />
          <p className="text-sm font-semibold text-foreground">
            {t(
              'heartRate.noWorkoutsInRange',
              'No workouts found in this date range'
            )}
          </p>
          <p className="text-xs text-muted-foreground">
            {t(
              'heartRate.noWorkoutsInRangeSub',
              'Log a workout or widen your date range filter to view exercise zone metrics.'
            )}
          </p>
        </div>
      )}
    </div>
  );
};

export default HeartRateWorkoutsSection;
