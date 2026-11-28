import { isValidTimeZone, todayInZone } from '@workspace/shared';
import { getEarliestReportDate } from '../models/reportHistoryRepository.js';
import { getUserPreferences } from '../models/preferenceRepository.js';
import { withFixedActor } from '../db/poolManager.js';
import type { ReportHistoryResponse } from '@workspace/shared';

export async function getReportHistory(
  userId: string,
  actorId: string
): Promise<ReportHistoryResponse> {
  return withFixedActor(actorId, async () => {
    const preferences = await getUserPreferences(userId);
    const timezone =
      preferences?.timezone && isValidTimeZone(preferences.timezone)
        ? preferences.timezone
        : 'UTC';
    const today = todayInZone(timezone);
    const earliestDate = await getEarliestReportDate(
      userId,
      actorId,
      today,
      timezone
    );
    return { earliestDate, today };
  });
}
