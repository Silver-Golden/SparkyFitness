import { useState } from 'react';
import '@testing-library/jest-dom';
import { fireEvent, render, screen, within } from '@testing-library/react';
import HeartRateWorkoutsSection from '@/pages/Reports/HeartRate/HeartRateWorkoutsSection';
import type { HeartRateChartTheme } from '@/pages/Reports/HeartRate/useHeartRateChartTheme';
import type { DailyExerciseEntry } from '@/types/reports';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (_key: string, fallback: string, values?: Record<string, number>) =>
      fallback.replace(/\{\{(\w+)\}\}/g, (_match, key: string) =>
        String(values?.[key] ?? '')
      ),
  }),
}));
jest.mock('@/contexts/PreferencesContext', () => ({
  usePreferences: () => ({
    formatDateInUserTimezone: (date: string) => date,
    dateFormat: 'yyyy-MM-dd',
    timezone: 'UTC',
  }),
}));
jest.mock('@/pages/Reports/HeartRate/WorkoutHeartRateItem', () => ({
  __esModule: true,
  default: ({ workout }: { workout: DailyExerciseEntry }) => (
    <div data-testid="workout-card">{workout.id}</div>
  ),
}));

const workouts = Array.from(
  { length: 205 },
  (_, index) =>
    ({
      id: `workout-${index + 1}`,
      entry_date: '2020-01-01',
      exercise_name: `Workout ${index + 1}`,
      duration_minutes: 30,
      calories_burned: 100,
      exercises: {
        id: `exercise-${index + 1}`,
        name: `Workout ${index + 1}`,
        category: null,
        images: null,
        primary_muscles: null,
        secondary_muscles: null,
        equipment: null,
        instructions: null,
        force: null,
        level: null,
        mechanic: null,
      },
      sets: [],
    }) satisfies DailyExerciseEntry
);
const setDayWindow = jest.fn();

function Harness() {
  const [filter, setFilter] = useState('all');
  return (
    <HeartRateWorkoutsSection
      data={{ relevantWorkouts: workouts, workoutSampleDays: {} }}
      heartRateWindow={{ setDayWindow }}
      chartTheme={{} as HeartRateChartTheme}
      workoutFilter={filter}
      setWorkoutFilter={setFilter}
      displayedWorkouts={
        filter === 'all' ? workouts : workouts.filter((w) => w.id === filter)
      }
    />
  );
}

describe('HeartRateWorkoutsSection pagination', () => {
  beforeEach(() => setDayWindow.mockClear());

  it('limits cards and options while allowing every page to be reached', () => {
    render(<Harness />);
    const select = screen.getByRole('combobox');
    expect(screen.getAllByTestId('workout-card')).toHaveLength(20);
    expect(within(select).getAllByRole('option')).toHaveLength(21);
    expect(screen.getByRole('status')).toHaveTextContent(
      'Showing 1–20 of 205 workouts'
    );

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getAllByTestId('workout-card')[0]).toHaveTextContent(
      'workout-21'
    );
    fireEvent.click(screen.getByRole('button', { name: 'Previous' }));
    expect(screen.getAllByTestId('workout-card')[0]).toHaveTextContent(
      'workout-1'
    );

    const page = screen.getByRole('spinbutton', { name: /Page/ });
    page.focus();
    fireEvent.change(page, { target: { value: '11' } });
    fireEvent.keyDown(page, { key: 'Enter' });
    expect(screen.getAllByTestId('workout-card')).toHaveLength(5);
    expect(screen.getByRole('status')).toHaveTextContent(
      'Showing 201–205 of 205 workouts'
    );
    expect(within(select).getAllByRole('option')).toHaveLength(6);
  });

  it('selects a workout, returns to all, and clears the selection on paging', () => {
    render(<Harness />);
    const select = screen.getByRole('combobox');
    fireEvent.change(select, { target: { value: 'workout-3' } });
    expect(screen.getAllByTestId('workout-card')).toHaveLength(1);
    expect(screen.getByTestId('workout-card')).toHaveTextContent('workout-3');
    expect(setDayWindow).toHaveBeenCalledWith({
      start: '2020-01-01',
      end: '2020-01-01',
    });
    fireEvent.change(select, { target: { value: 'all' } });
    expect(screen.getAllByTestId('workout-card')).toHaveLength(20);
    fireEvent.change(select, { target: { value: 'workout-3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(select).toHaveValue('all');
    expect(screen.getAllByTestId('workout-card')[0]).toHaveTextContent(
      'workout-21'
    );
  });
});
