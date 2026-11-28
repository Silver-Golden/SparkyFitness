import { z } from 'zod';
import { isDayString } from '../../utils/timezone.ts';

const daySchema = z.string().refine(isDayString);

export const reportHistoryResponseSchema = z
  .object({
    earliestDate: daySchema.nullable(),
    today: daySchema,
  })
  .refine((value) => !value.earliestDate || value.earliestDate <= value.today, {
    message: 'Earliest date must not be after today',
    path: ['earliestDate'],
  });

export type ReportHistoryResponse = z.infer<typeof reportHistoryResponseSchema>;
