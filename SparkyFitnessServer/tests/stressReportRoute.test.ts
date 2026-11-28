import { beforeEach, describe, expect, it, vi } from 'vitest';
import express, {
  type NextFunction,
  type Request,
  type Response,
} from 'express';
// @ts-expect-error No declaration is provided for supertest in this package.
import request from 'supertest';
import genericHealthRoutes from '../routes/genericHealthRoutes.js';
import { getStressReport } from '../models/stressReportRepository.js';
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
vi.mock('../models/stressReportRepository.js', () => ({
  getStressReport: vi.fn(),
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
const query = 'startDate=2020-01-01&endDate=2020-01-02&timezone=UTC';

describe('GET /generic-health/stress-report', () => {
  beforeEach(() => vi.resetAllMocks());

  it('checks delegated access and passes the actor to the repository', async () => {
    vi.mocked(canAccessUserData).mockResolvedValue(true);
    vi.mocked(getStressReport).mockResolvedValue({
      aggregated: false,
      bucketMilliseconds: null,
      points: [],
    });
    const response = await request(app).get(
      `/generic-health/stress-report?${query}&userId=${target}`
    );
    expect(response.status).toBe(200);
    expect(canAccessUserData).toHaveBeenCalledWith(
      target,
      'checkin_read',
      actor
    );
    expect(getStressReport).toHaveBeenCalledWith(
      target,
      actor,
      '2020-01-01',
      '2020-01-02',
      'UTC'
    );
  });

  it('rejects invalid input and denied access', async () => {
    expect(
      (
        await request(app).get(
          `/generic-health/stress-report?${query}&userId=invalid`
        )
      ).status
    ).toBe(400);
    expect(permissionCheck).not.toHaveBeenCalled();
    expect(
      (
        await request(app).get(
          '/generic-health/stress-report?startDate=2020-02-30'
        )
      ).status
    ).toBe(400);
    vi.mocked(canAccessUserData).mockResolvedValue(false);
    expect(
      (
        await request(app).get(
          `/generic-health/stress-report?${query}&userId=${target}`
        )
      ).status
    ).toBe(403);
    expect(getStressReport).not.toHaveBeenCalled();
  });

  it('surfaces repository errors', async () => {
    vi.mocked(getStressReport).mockRejectedValue(
      new Error('database unavailable')
    );
    expect(
      (await request(app).get(`/generic-health/stress-report?${query}`)).status
    ).toBe(500);
  });
});
