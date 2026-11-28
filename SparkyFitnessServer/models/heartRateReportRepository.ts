import { getClient } from '../db/poolManager.js';
import { workoutClockWindow } from '@workspace/shared';
import type { HeartRateReportResponse } from '@workspace/shared';

type Workout = {
  id: string;
  entry_date: string;
  entry_time: string | null;
  record_timezone: string | null;
  duration_minutes: number | null;
  exercise_name: string | null;
  avg_heart_rate: number | null;
  max_heart_rate: number | null;
};

type Sample = { t?: string; bpm?: number; ex?: string };
type Bucket = { entry_date: string; samples: Sample[] };
type Day = HeartRateReportResponse['days'][number];

export async function getHeartRateReport(
  userId: string,
  actorId: string,
  startDate: string,
  endDate: string,
  browserTimezone: string,
  profileTimezone: string
): Promise<HeartRateReportResponse> {
  const client = await getClient(userId, actorId);
  let inTransaction = false;
  try {
    // A cursor keeps only a few daily buckets in memory: a long history can
    // contain millions of readings even though its chart needs daily totals.
    // One read-only snapshot keeps workout matching and the summaries consistent.
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    inTransaction = true;
    const result: { rows: Workout[] } = await client.query(
      `SELECT id, entry_date, entry_time, record_timezone, duration_minutes, exercise_name, avg_heart_rate, max_heart_rate
       FROM exercise_entries
       WHERE user_id = $1 AND entry_date BETWEEN $2 AND $3`,
      [userId, startDate, endDate]
    );
    const workoutsByDay = new Map<string, Workout[]>();
    const workoutIds = new Set(result.rows.map((workout) => workout.id));
    const clockByUtcDay = new Map<
      number,
      Array<{ id: string; startMs: number; endMs: number }>
    >();
    const longWindows: Array<{ id: string; startMs: number; endMs: number }> =
      [];
    for (const workout of result.rows) {
      const clock = workoutClockWindow(workout, profileTimezone);
      if (clock) {
        const firstDay = Math.floor(clock.startMs / 86400000);
        const lastDay = Math.floor(clock.endMs / 86400000);
        if (lastDay - firstDay > 30) {
          longWindows.push({ id: workout.id, ...clock });
        } else {
          for (let day = firstDay; day <= lastDay; day++) {
            const windows = clockByUtcDay.get(day) ?? [];
            windows.push({ id: workout.id, ...clock });
            clockByUtcDay.set(day, windows);
          }
        }
      }
      if (
        Number(workout.avg_heart_rate || 0) > 0 ||
        Number(workout.max_heart_rate || 0) > 0
      ) {
        continue;
      }
      const items = workoutsByDay.get(workout.entry_date) ?? [];
      items.push(workout);
      workoutsByDay.set(workout.entry_date, items);
    }

    const formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: browserTimezone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    const matched = new Set<string>();
    const sampleDays = new Map<string, Set<string>>();
    const noteSampleDay = (id: string, day: string) => {
      const days = sampleDays.get(id) ?? new Set<string>();
      days.add(day);
      sampleDays.set(id, days);
    };
    const days = new Map<string, Day>();
    await client.query(
      `DECLARE heart_rate_report NO SCROLL CURSOR FOR
       SELECT entry_date, samples FROM health_metric_samples
       WHERE user_id = $1 AND metric = 'heart_rate' AND entry_date BETWEEN $2 AND $3
       ORDER BY entry_date`,
      [userId, startDate, endDate]
    );
    while (true) {
      const batch: { rows: Bucket[] } = await client.query(
        'FETCH FORWARD 32 FROM heart_rate_report'
      );
      if (batch.rows.length === 0) {
        break;
      }
      for (const bucket of batch.rows) {
        let day = days.get(bucket.entry_date);
        const workouts = workoutsByDay.get(bucket.entry_date) ?? [];
        for (const sample of bucket.samples) {
          if (typeof sample.bpm !== 'number') {
            continue;
          }
          const timestamp = sample.t ? Date.parse(sample.t) : NaN;
          if (Number.isFinite(timestamp)) {
            if (sample.ex && workoutIds.has(sample.ex)) {
              noteSampleDay(sample.ex, bucket.entry_date);
            } else if (
              !sample.ex &&
              (clockByUtcDay.size > 0 || longWindows.length > 0)
            ) {
              const intervals =
                clockByUtcDay.get(Math.floor(timestamp / 86400000)) ?? [];
              for (const interval of [...intervals, ...longWindows]) {
                if (
                  timestamp >= interval.startMs &&
                  timestamp <= interval.endMs
                ) {
                  noteSampleDay(interval.id, bucket.entry_date);
                }
              }
            }
          }
          if (sample.bpm <= 0) {
            continue;
          }
          let sampleMinute: number | undefined;
          for (const workout of workouts) {
            if (matched.has(workout.id)) {
              continue;
            }
            if (
              sample.ex === workout.id ||
              (workout.exercise_name && sample.ex === workout.exercise_name)
            ) {
              matched.add(workout.id);
              continue;
            }
            if (!workout.entry_time?.includes(':') || !sample.t) {
              continue;
            }
            if (!Number.isFinite(timestamp)) {
              continue;
            }
            if (sampleMinute === undefined) {
              const time = formatter.format(timestamp);
              sampleMinute =
                Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
            }
            const [startHour, startMinute] = workout.entry_time
              .split(':')
              .map(Number);
            const start = startHour * 60 + startMinute;
            const end =
              start +
              Math.max(1, Math.round(Number(workout.duration_minutes || 0)));
            if (sampleMinute >= start && sampleMinute <= end) {
              matched.add(workout.id);
            }
          }
          if (!sample.t) {
            continue;
          }
          if (!Number.isFinite(timestamp)) {
            continue;
          }
          if (!day) {
            day = {
              date: bucket.entry_date,
              count: 0,
              sum: 0,
              min: sample.bpm,
              max: sample.bpm,
            };
            days.set(bucket.entry_date, day);
          }
          day.count++;
          day.sum += sample.bpm;
          day.min = Math.min(day.min, sample.bpm);
          day.max = Math.max(day.max, sample.bpm);
        }
      }
    }
    await client.query('COMMIT');
    inTransaction = false;
    return {
      days: [...days.values()],
      matchedWorkoutIds: [...matched],
      workoutSampleDays: Object.fromEntries(
        [...sampleDays].map(([id, dates]) => [id, [...dates].sort()])
      ),
    };
  } catch (error) {
    if (inTransaction) {
      await client.query('ROLLBACK');
    }
    throw error;
  } finally {
    client.release();
  }
}
