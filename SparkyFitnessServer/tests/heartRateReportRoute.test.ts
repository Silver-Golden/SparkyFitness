import { beforeEach, describe, expect, it, vi } from 'vitest';
import express, {
  type NextFunction,
  type Request,
  type Response,
} from 'express';
// @ts-expect-error No declaration is provided for supertest in this package.
import request from 'supertest';
import genericHealthRoutes from '../routes/genericHealthRoutes.js';
import { getHeartRateReport } from '../models/heartRateReportRepository.js';
import { canAccessUserData } from '../utils/permissionUtils.js';

const actor = '00000000-0000-4000-8000-000000000001';
const target = '00000000-0000-4000-8000-000000000002';
const permissionCheck = vi.hoisted(() => vi.fn());
vi.mock('../middleware/checkPermissionMiddleware.js', () => ({
  default: () => (_req: Request, _res: Response, next: NextFunction) => {
    permissionCheck();
    next();
  },
}));
vi.mock('../models/heartRateReportRepository.js', () => ({
  getHeartRateReport: vi.fn(),
}));
vi.mock('../utils/permissionUtils.js', () => ({ canAccessUserData: vi.fn() }));

const app = express();
app.use((req, _res, next) => {
  req.userId = actor;
  req.authenticatedUserId = actor;
  next();
});
app.use('/generic-health', genericHealthRoutes);
app.use(
  (_error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    res.status(500).json({ error: 'failed' });
  }
);
const query =
  'startDate=2020-01-01&endDate=2020-01-02&browserTimezone=UTC&profileTimezone=UTC';

describe('GET /generic-health/heart-rate-report', () => {
  beforeEach(() => vi.resetAllMocks());

  it('checks both the target grant and the authenticated actor', async () => {
    vi.mocked(canAccessUserData).mockResolvedValue(true);
    vi.mocked(getHeartRateReport).mockResolvedValue({
      days: [],
      matchedWorkoutIds: [],
      workoutSampleDays: {},
    });
    const response = await request(app).get(
      `/generic-health/heart-rate-report?${query}&userId=${target}`
    );
    expect(response.status).toBe(200);
    expect(canAccessUserData).toHaveBeenCalledWith(
      target,
      'checkin_read',
      actor
    );
    expect(getHeartRateReport).toHaveBeenCalledWith(
      target,
      actor,
      '2020-01-01',
      '2020-01-02',
      'UTC',
      'UTC'
    );
  });

  it('rejects invalid input before the permission middleware and denied targets before the query', async () => {
    expect(
      (
        await request(app).get(
          `/generic-health/heart-rate-report?${query}&userId=invalid`
        )
      ).status
    ).toBe(400);
    expect(permissionCheck).not.toHaveBeenCalled();
    expect(
      (
        await request(app).get(
          '/generic-health/heart-rate-report?startDate=2020-02-30'
        )
      ).status
    ).toBe(400);
    vi.mocked(canAccessUserData).mockResolvedValue(false);
    expect(
      (
        await request(app).get(
          `/generic-health/heart-rate-report?${query}&userId=${target}`
        )
      ).status
    ).toBe(403);
    expect(getHeartRateReport).not.toHaveBeenCalled();
  });

  it('propagates database failures', async () => {
    vi.mocked(getHeartRateReport).mockRejectedValue(
      new Error('database unavailable')
    );
    expect(
      (await request(app).get(`/generic-health/heart-rate-report?${query}`))
        .status
    ).toBe(500);
  });
});
