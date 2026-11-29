import { afterEach, describe, expect, it, vi } from 'vitest';
import { getReportHistory } from '../services/reportHistoryService.js';
import { getEarliestReportDate } from '../models/reportHistoryRepository.js';
import { getUserPreferences } from '../models/preferenceRepository.js';
import { withFixedActor } from '../db/poolManager.js';
import { reportHistoryResponseSchema } from '@workspace/shared';

vi.mock('../db/poolManager.js', () => ({
  withFixedActor: vi.fn((_actor: string, callback: () => Promise<unknown>) =>
    callback()
  ),
}));
vi.mock('../models/reportHistoryRepository.js', () => ({
  getEarliestReportDate: vi.fn(),
}));
vi.mock('../models/preferenceRepository.js', () => ({
  getUserPreferences: vi.fn(),
}));

describe('report history', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.resetAllMocks();
  });

  it('uses the profile timezone and fixes the real actor', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T01:00:00Z'));
    vi.mocked(getUserPreferences).mockResolvedValue({
      timezone: 'America/Los_Angeles',
    });
    vi.mocked(getEarliestReportDate).mockResolvedValue('2020-03-01');

    expect(await getReportHistory('target', 'actor')).toEqual({
      earliestDate: '2020-03-01',
      today: '2025-12-31',
    });
    expect(withFixedActor).toHaveBeenCalledWith('actor', expect.any(Function));
    expect(getEarliestReportDate).toHaveBeenCalledWith(
      'target',
      'actor',
      '2025-12-31',
      'America/Los_Angeles'
    );
  });

  it('rejects invalid and future dates in the response contract', () => {
    expect(
      reportHistoryResponseSchema.safeParse({
        earliestDate: '2026-02-30',
        today: '2026-03-01',
      }).success
    ).toBe(false);
    expect(
      reportHistoryResponseSchema.safeParse({
        earliestDate: '2026-03-02',
        today: '2026-03-01',
      }).success
    ).toBe(false);
    expect(
      reportHistoryResponseSchema.safeParse({
        earliestDate: null,
        today: '2026-03-01',
      }).success
    ).toBe(true);
  });
});
