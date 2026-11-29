import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getClient } from '../db/poolManager.js';
import { getHeartRateReport } from '../models/heartRateReportRepository.js';

vi.mock('../db/poolManager.js', () => ({ getClient: vi.fn() }));

describe('heart rate report repository', () => {
  const query = vi.fn();
  const release = vi.fn();

  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(getClient).mockResolvedValue({ query, release });
  });

  it('combines all sources, excludes invalid chart readings, and matches workouts in browser time', async () => {
    query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'timed',
            entry_date: '2020-01-01',
            entry_time: '10:00',
            duration_minutes: 30,
            exercise_name: 'Run',
          },
          {
            id: 'tagged',
            entry_date: '2020-01-01',
            entry_time: null,
            duration_minutes: 30,
            exercise_name: 'Swim',
          },
          {
            id: 'direct',
            entry_date: '2020-01-01',
            entry_time: '10:00',
            avg_heart_rate: 80,
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({
        rows: [
          {
            entry_date: '2020-01-01',
            samples: [
              { t: '2020-01-01T18:05:00Z', bpm: 100 },
              { t: 'bad-date', bpm: 90, ex: 'tagged' },
              { t: '2020-01-01T18:10:00Z', bpm: 0 },
            ],
          },
          {
            entry_date: '2020-01-01',
            samples: [{ t: '2020-01-01T19:00:00Z', bpm: 80 }],
          },
          {
            entry_date: '2020-01-02',
            samples: [
              { t: '2020-01-02T18:00:00Z', bpm: 120 },
              { t: '2020-01-02T18:01:00Z', bpm: 0, ex: 'tagged' },
            ],
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });

    const result = await getHeartRateReport(
      'target',
      'actor',
      '2020-01-01',
      '2020-01-02',
      'America/Los_Angeles',
      'America/Los_Angeles'
    );
    expect(result.days).toEqual([
      { date: '2020-01-01', count: 2, sum: 180, min: 80, max: 100 },
      { date: '2020-01-02', count: 1, sum: 120, min: 120, max: 120 },
    ]);
    expect(result.matchedWorkoutIds.sort()).toEqual(['tagged', 'timed']);
    expect(result.workoutSampleDays).toEqual({
      timed: ['2020-01-01'],
      tagged: ['2020-01-02'],
    });
    expect(getClient).toHaveBeenCalledWith('target', 'actor');
    expect(query).toHaveBeenCalledWith(
      'FETCH FORWARD 32 FROM heart_rate_report'
    );
    expect(release).toHaveBeenCalledOnce();
  });

  it('rolls back and surfaces a database error', async () => {
    query
      .mockResolvedValueOnce({ rows: [] })
      .mockRejectedValueOnce(new Error('database failed'))
      .mockResolvedValueOnce({ rows: [] });
    await expect(
      getHeartRateReport(
        'target',
        'actor',
        '2020-01-01',
        '2020-01-02',
        'UTC',
        'UTC'
      )
    ).rejects.toThrow('database failed');
    expect(query).toHaveBeenCalledWith('ROLLBACK');
    expect(release).toHaveBeenCalledOnce();
  });

  it('finds cross-midnight workout samples using the recorded timezone and tagged samples on other days', async () => {
    query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'travel',
            entry_date: '2020-01-01',
            entry_time: '23:50',
            record_timezone: 'America/New_York',
            duration_minutes: 30,
            exercise_name: 'Run',
            avg_heart_rate: 100,
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({
        rows: [
          {
            entry_date: '2020-01-02',
            samples: [
              { t: '2020-01-02T05:00:00Z', bpm: 120 },
              { t: '2020-01-02T05:00:00Z', bpm: 110, ex: 'other' },
            ],
          },
          {
            entry_date: '2020-01-03',
            samples: [{ t: '2020-01-03T08:00:00Z', bpm: 130, ex: 'travel' }],
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });

    const result = await getHeartRateReport(
      'target',
      'actor',
      '2020-01-01',
      '2020-01-03',
      'UTC',
      'UTC'
    );
    expect(result.workoutSampleDays).toEqual({
      travel: ['2020-01-02', '2020-01-03'],
    });
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('entry_time, record_timezone, duration_minutes'),
      ['target', '2020-01-01', '2020-01-03']
    );
  });
});
