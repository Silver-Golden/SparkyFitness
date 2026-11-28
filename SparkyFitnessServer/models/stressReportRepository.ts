import {
  dayToUtcRange,
  instantToDay,
  parseStressMeasurementValue,
} from '@workspace/shared';
import type { StressReportResponse } from '@workspace/shared';
import { getClient } from '../db/poolManager.js';

const MAX_POINTS = 2000;

export async function getStressReport(
  userId: string,
  actorId: string,
  startDate: string,
  endDate: string,
  timezone: string
): Promise<StressReportResponse> {
  const start = dayToUtcRange(startDate, timezone).start.getTime();
  const end = dayToUtcRange(endDate, timezone).end.getTime();
  const bucketMilliseconds = Math.ceil((end - start) / MAX_POINTS);
  const buckets = new Map<number, { sum: number; count: number }>();
  const days = new Map<
    string,
    { sum: number; count: number; minimum: number; maximum: number }
  >();
  let currentDay: { date: string; start: number; end: number } | undefined;
  const raw: StressReportResponse['points'] = [];
  let total = 0;
  const client = await getClient(userId, actorId);
  let inTransaction = false;
  try {
    await client.query('BEGIN READ ONLY');
    inTransaction = true;
    // Sample timestamps, not the containing row's date, decide range membership.
    // A cursor avoids assembling a potentially enormous response in memory.
    await client.query(
      `DECLARE stress_report NO SCROLL CURSOR FOR
       SELECT m.value FROM custom_measurements m
       JOIN custom_categories c ON c.id = m.category_id AND c.user_id = m.user_id
       WHERE m.user_id = $1 AND c.name = 'Raw Stress Data' AND m.value IS NOT NULL`,
      [userId]
    );
    while (true) {
      const batch: { rows: { value: string }[] } = await client.query(
        'FETCH FORWARD 8 FROM stress_report'
      );
      if (batch.rows.length === 0) {
        break;
      }
      for (const row of batch.rows) {
        for (const item of parseStressMeasurementValue(row.value)) {
          if (typeof item !== 'object' || item === null) {
            throw new Error('Invalid raw stress reading');
          }
          const point = item as Record<string, unknown>;
          if (
            typeof point.time !== 'string' ||
            typeof point.stress_level !== 'number' ||
            !Number.isFinite(point.stress_level)
          ) {
            throw new Error('Invalid raw stress reading');
          }
          const timestamp = Date.parse(point.time);
          if (!Number.isFinite(timestamp)) {
            throw new Error('Invalid raw stress timestamp');
          }
          if (timestamp < start || timestamp >= end || point.stress_level < 0) {
            continue;
          }
          if (
            !currentDay ||
            timestamp < currentDay.start ||
            timestamp >= currentDay.end
          ) {
            const date = instantToDay(timestamp, timezone);
            const range = dayToUtcRange(date, timezone);
            currentDay = {
              date,
              start: range.start.getTime(),
              end: range.end.getTime(),
            };
          }
          const daily = days.get(currentDay.date);
          if (daily) {
            daily.sum += point.stress_level;
            daily.count++;
            daily.minimum = Math.min(daily.minimum, point.stress_level);
            daily.maximum = Math.max(daily.maximum, point.stress_level);
          } else {
            days.set(currentDay.date, {
              sum: point.stress_level,
              count: 1,
              minimum: point.stress_level,
              maximum: point.stress_level,
            });
          }
          const index = Math.floor((timestamp - start) / bucketMilliseconds);
          const bucket = buckets.get(index) ?? { sum: 0, count: 0 };
          bucket.sum += point.stress_level;
          bucket.count++;
          buckets.set(index, bucket);
          total++;
          if (total <= MAX_POINTS) {
            raw.push({
              time: new Date(timestamp).toISOString(),
              stress_level: point.stress_level,
              count: 1,
            });
          }
        }
      }
    }
    await client.query('COMMIT');
    inTransaction = false;
    const daily = [...days.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, summary]) => ({
        date,
        minimum: summary.minimum,
        average: summary.sum / summary.count,
        maximum: summary.maximum,
        count: summary.count,
      }));
    if (total <= MAX_POINTS) {
      raw.sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
      return {
        aggregated: false,
        bucketMilliseconds: null,
        points: raw,
        daily,
      };
    }
    const points = [...buckets.entries()]
      .sort(([a], [b]) => a - b)
      .map(([index, bucket]) => ({
        time: new Date(start + index * bucketMilliseconds).toISOString(),
        stress_level: bucket.sum / bucket.count,
        count: bucket.count,
      }));
    return { aggregated: true, bucketMilliseconds, points, daily };
  } catch (error) {
    if (inTransaction) {
      await client.query('ROLLBACK');
    }
    throw error;
  } finally {
    client.release();
  }
}
