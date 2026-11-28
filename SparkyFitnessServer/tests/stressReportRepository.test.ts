import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getClient } from '../db/poolManager.js';
import { getStressReport } from '../models/stressReportRepository.js';

vi.mock('../db/poolManager.js', () => ({ getClient: vi.fn() }));

describe('stress report repository', () => {
  const query = vi.fn();
  const release = vi.fn();

  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(getClient).mockResolvedValue({ query, release });
  });

  it('filters actual timestamps in the selected timezone and sorts across rows', async () => {
    query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({
        rows: [
          {
            value: JSON.stringify([
              { time: '2026-03-09T03:59:59Z', stress_level: 30 },
              { time: '2026-03-09T04:00:00Z', stress_level: 90 },
            ]),
          },
          {
            value: JSON.stringify([
              { time: '2026-03-08T05:00:00Z', stress_level: 10 },
              { time: '2026-03-08T04:59:59Z', stress_level: 80 },
              { time: '2026-03-08T12:00:00Z', stress_level: -1 },
            ]),
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });
    const report = await getStressReport(
      'target',
      'actor',
      '2026-03-08',
      '2026-03-08',
      'America/New_York'
    );
    expect(report).toEqual({
      aggregated: false,
      bucketMilliseconds: null,
      points: [
        { time: '2026-03-08T05:00:00.000Z', stress_level: 10, count: 1 },
        { time: '2026-03-09T03:59:59.000Z', stress_level: 30, count: 1 },
      ],
      daily: [
        {
          date: '2026-03-08',
          minimum: 10,
          average: 20,
          maximum: 30,
          count: 2,
        },
      ],
    });
    expect(getClient).toHaveBeenCalledWith('target', 'actor');
    expect(release).toHaveBeenCalledOnce();
  });

  it('switches to bounded exact averages after 2000 readings', async () => {
    const samples = Array.from({ length: 2001 }, (_, index) => ({
      time: '2026-01-01T00:00:00Z',
      stress_level: index % 2 === 0 ? 20 : 40,
    }));
    query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ value: JSON.stringify(samples) }] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });
    const report = await getStressReport(
      'user',
      'user',
      '2026-01-01',
      '2026-01-01',
      'UTC'
    );
    expect(report.aggregated).toBe(true);
    expect(report.bucketMilliseconds).toBe(43200);
    expect(report.points).toHaveLength(1);
    expect(report.points[0]?.count).toBe(2001);
    expect(report.points[0]?.stress_level).toBeCloseTo(
      (1001 * 20 + 1000 * 40) / 2001
    );
    expect(report.daily).toEqual([
      {
        date: '2026-01-01',
        minimum: 20,
        average: (1001 * 20 + 1000 * 40) / 2001,
        maximum: 40,
        count: 2001,
      },
    ]);
  });

  it('groups unordered readings by local calendar day across a DST change', async () => {
    query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({
        rows: [
          {
            value: JSON.stringify([
              { time: '2026-03-09T04:00:00Z', stress_level: 80 },
              { time: '2026-03-08T05:00:00Z', stress_level: 10 },
              { time: '2026-03-09T03:59:59Z', stress_level: 50 },
              { time: '2026-03-09T04:00:01Z', stress_level: -1 },
              { time: '2026-03-08T04:59:59Z', stress_level: 100 },
            ]),
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });
    const report = await getStressReport(
      'user',
      'user',
      '2026-03-08',
      '2026-03-09',
      'America/New_York'
    );
    expect(report.daily).toEqual([
      { date: '2026-03-08', minimum: 10, average: 30, maximum: 50, count: 2 },
      { date: '2026-03-09', minimum: 80, average: 80, maximum: 80, count: 1 },
    ]);
  });

  it('keeps 2000 individual readings and handles legacy encoded objects', async () => {
    const readings = Array.from({ length: 1999 }, () => ({
      time: '2026-01-01T00:00:00Z',
      stress_level: 20,
    }));
    query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({
        rows: [
          { value: JSON.stringify(readings) },
          {
            value:
              '"{\\"time\\":\\"2026-01-01T01:00:00Z\\",\\"stress_level\\":30}"',
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });
    const report = await getStressReport(
      'user',
      'user',
      '2026-01-01',
      '2026-01-01',
      'UTC'
    );
    expect(report.aggregated).toBe(false);
    expect(report.points).toHaveLength(2000);
    expect(report.points[1999]?.stress_level).toBe(30);
  });

  it('rolls back and surfaces malformed data', async () => {
    query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ value: 'bad json' }] })
      .mockResolvedValueOnce({ rows: [] });
    await expect(
      getStressReport('user', 'user', '2026-01-01', '2026-01-01', 'UTC')
    ).rejects.toThrow();
    expect(query).toHaveBeenCalledWith('ROLLBACK');
    expect(release).toHaveBeenCalledOnce();
  });
});
