import { z } from 'zod';
import { createZodDto } from '../../common/validation/zod-dto.js';
import { CorrectionRequestStatus } from '../../generated/prisma/enums.js';
import { instant } from './sessions.dto.js';

export const MAX_SPAN_MS = 24 * 60 * 60 * 1000;

const reason = z.string().trim().min(3).max(500);

export class CreateCorrectionRequestDto extends createZodDto(
  z
    .object({
      date: z.iso.date(),
      clockIn: instant,
      clockOut: instant,
      reason,
    })
    .refine(({ clockIn, clockOut }) => clockOut > clockIn, {
      message: 'clockOut must be after clockIn',
      path: ['clockOut'],
    })
    .refine(
      ({ clockIn, clockOut }) =>
        clockOut.getTime() - clockIn.getTime() <= MAX_SPAN_MS,
      { message: 'A correction cannot exceed 24 hours', path: ['clockOut'] },
    ),
) {}

export class ListCorrectionRequestsQueryDto extends createZodDto(
  z.object({ status: z.enum(CorrectionRequestStatus).optional() }),
) {}

export class ApproveCorrectionRequestDto extends createZodDto(
  z.object({ comment: z.string().trim().max(500).nullable().optional() }),
) {}

export class RejectCorrectionRequestDto extends createZodDto(
  z.object({ comment: z.string().trim().min(3).max(500) }),
) {}
