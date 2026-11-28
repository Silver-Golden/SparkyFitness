import { z } from 'zod';
import { isDayString, isValidTimeZone } from '../../utils/timezone.ts';

export const heartRateReportQuerySchema = z
  .object({
    startDate: z.string().refine(isDayString),
    endDate: z.string().refine(isDayString),
    browserTimezone: z.string().refine(isValidTimeZone),
    profileTimezone: z.string().refine(isValidTimeZone),
    userId: z.uuid().optional(),
  })
  .refine((value) => value.startDate <= value.endDate, {
    message: 'startDate must not be after endDate',
  });

export const heartRateReportResponseSchema = z.object({
  days: z.array(
    z.object({
      date: z.string().refine(isDayString),
      count: z.number().int().positive(),
      sum: z.number().finite(),
      min: z.number().finite(),
      max: z.number().finite(),
    })
  ),
  matchedWorkoutIds: z.array(z.string()),
  workoutSampleDays: z.record(
    z.string(),
    z.array(z.string().refine(isDayString))
  ),
});

export type HeartRateReportResponse = z.infer<
  typeof heartRateReportResponseSchema
>;
