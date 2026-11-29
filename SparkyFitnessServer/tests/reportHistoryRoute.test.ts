import { beforeEach, describe, expect, it, vi } from 'vitest';
import express, {
  type NextFunction,
  type Request,
  type Response,
} from 'express';
// @ts-expect-error No declaration is provided for supertest in this package.
import request from 'supertest';
import { getReportHistory } from '../services/reportHistoryService.js';
import reportRoutes from '../routes/v2/reportRoutes.js';

const actor = '00000000-0000-4000-8000-000000000001';
const target = '00000000-0000-4000-8000-000000000002';
const permissionCheck = vi.hoisted(() => vi.fn());

vi.mock('../middleware/onBehalfOfMiddleware.js', () => ({
  default: (req: Request, _res: Response, next: NextFunction) => {
    req.userId = actor;
    req.authenticatedUserId = actor;
    next();
  },
}));
vi.mock('../middleware/checkPermissionMiddleware.js', () => ({
  default: () => (_req: Request, _res: Response, next: NextFunction) => {
    permissionCheck();
    next();
  },
}));
vi.mock('../services/reportHistoryService.js', () => ({
  getReportHistory: vi.fn(),
}));

const app = express();
app.use('/v2/reports', reportRoutes);
app.use(
  (_error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    res.status(500).json({ error: 'failed' });
  }
);

describe('GET /v2/reports/history', () => {
  beforeEach(() => vi.resetAllMocks());

  it('passes the selected profile and authenticated actor to the service', async () => {
    vi.mocked(getReportHistory).mockResolvedValue({
      earliestDate: '2000-01-01',
      today: '2026-11-28',
    });
    const response = await request(app).get(
      `/v2/reports/history?userId=${target}`
    );
    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      earliestDate: '2000-01-01',
      today: '2026-11-28',
    });
    expect(getReportHistory).toHaveBeenCalledWith(target, actor);
  });

  it('uses the active profile and returns an explicit empty history', async () => {
    vi.mocked(getReportHistory).mockResolvedValue({
      earliestDate: null,
      today: '2026-11-28',
    });
    const response = await request(app).get('/v2/reports/history');
    expect(response.status).toBe(200);
    expect(response.body.earliestDate).toBeNull();
    expect(getReportHistory).toHaveBeenCalledWith(actor, actor);
  });

  it('rejects invalid targets and propagates service failures', async () => {
    expect(
      (await request(app).get('/v2/reports/history?userId=invalid')).status
    ).toBe(400);
    expect(permissionCheck).not.toHaveBeenCalled();
    vi.mocked(getReportHistory).mockRejectedValue(
      new Error('database unavailable')
    );
    expect((await request(app).get('/v2/reports/history')).status).toBe(500);
  });
});
