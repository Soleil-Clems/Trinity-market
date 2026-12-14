import { z } from 'zod';
import { createZodDto } from '../../common/validation/zod-dto.js';

export const MAX_SUMMARY_DAYS = 366;
const DAY_MS = 24 * 60 * 60 * 1000;

export class SummaryQueryDto extends createZodDto(
  z
    .object({
      from: z.iso.date(),
      to: z.iso.date(),
      granularity: z.enum(['day', 'week']).default('day'),
    })
    .refine(({ from, to }) => from <= to, {
      message: 'from must not be after to',
      path: ['from'],
    })
    .refine(
      ({ from, to }) =>
        (Date.parse(to) - Date.parse(from)) / DAY_MS < MAX_SUMMARY_DAYS,
      {
        message: `The period cannot exceed ${MAX_SUMMARY_DAYS} days`,
        path: ['to'],
      },
    ),
) {}
