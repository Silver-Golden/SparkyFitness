import type { HealthMetricSamples } from '@workspace/shared';

/**
 * Index samples once when many days need lookup.
 * A separate full scan for each workout makes long reports quadratic.
 */
export function indexSamplesByDay(
  rows: readonly HealthMetricSamples[] | null | undefined
): Map<string, unknown[]> {
  const byDay = new Map<string, unknown[]>();
  for (const row of rows ?? []) {
    const day = String(row.entry_date || '').slice(0, 10);
    if (!Array.isArray(row.samples)) {
      continue;
    }
    const samples = byDay.get(day) ?? [];
    // Avoid spreading a full day: Safari limits the number of call arguments.
    for (const sample of row.samples) {
      samples.push(sample);
    }
    byDay.set(day, samples);
  }
  return byDay;
}

/**
 * Every sample stored for `day`, across all of its rows. A day has one row per
 * source, and GET /generic-health/samples orders rows by day only, so taking
 * the first row would chart whichever source happened to come back first.
 */
export function samplesForDay(
  rows: readonly HealthMetricSamples[] | null | undefined,
  day: string
): unknown[] {
  const out: unknown[] = [];
  for (const row of rows ?? []) {
    if (String(row.entry_date || '').slice(0, 10) !== day) continue;
    if (!Array.isArray(row.samples)) continue;
    // One push per sample: spreading a full day (86,400 readings at 1 Hz)
    // passes more arguments than Safari allows and throws.
    for (const sample of row.samples) out.push(sample);
  }
  return out;
}
