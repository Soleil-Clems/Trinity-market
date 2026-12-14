import { z } from 'zod';
import { createZodDto } from '../../common/validation/zod-dto.js';

export const MAX_RANGE_DAYS = 366;

export const instant = z.iso
  .datetime({ offset: true })
  .transform((value) => new Date(value));

export class CorrectSessionDto extends createZodDto(
  z
    .object({
      clockIn: instant.optional(),
      clockOut: instant.optional(),
      reason: z.string().trim().min(3).max(500),
    })
    .refine(
      (body) => body.clockIn !== undefined || body.clockOut !== undefined,
      { message: 'Give clockIn, clockOut or both', path: ['clockIn'] },
    ),
) {}

export class SessionsQueryDto extends createZodDto(
  z
    .object({
      from: instant.optional(),
      to: instant.optional(),
    })
    .refine(({ from, to }) => !from || !to || from.getTime() < to.getTime(), {
      message: 'from must be before to',
      path: ['from'],
    }),
) {}

export class CreateSessionDto extends createZodDto(
  z
    .object({
      userId: z.uuid(),
      clockIn: instant,
      clockOut: instant.nullable().optional(),
      reason: z.string().trim().min(3).max(500),
    })
    .refine(({ clockIn, clockOut }) => !clockOut || clockOut > clockIn, {
      message: 'clockOut must be after clockIn',
      path: ['clockOut'],
    }),
) {}
