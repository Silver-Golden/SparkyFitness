import { z } from 'zod';
import { isDayString, isValidTimeZone } from '../../utils/timezone.ts';

export const stressReportQuerySchema = z
  .object({
    startDate: z.string().refine(isDayString),
    endDate: z.string().refine(isDayString),
    timezone: z.string().refine(isValidTimeZone),
    userId: z.uuid().optional(),
  })
  .refine((value) => value.startDate <= value.endDate);

export const stressReportResponseSchema = z.object({
  aggregated: z.boolean(),
  bucketMilliseconds: z.number().int().positive().nullable(),
  points: z.array(
    z.object({
      time: z.string(),
      stress_level: z.number().finite(),
      count: z.number().int().positive(),
    })
  ),
});

export type StressReportResponse = z.infer<typeof stressReportResponseSchema>;
