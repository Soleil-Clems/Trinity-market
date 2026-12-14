import {
  ConflictException,
  ForbiddenException,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common';
import { DateTime } from 'luxon';
import { z } from 'zod';
import { AccessPolicyService } from '../auth/access/access-policy.service.js';
import { FORBIDDEN_MESSAGE } from '../auth/access/roles.guard.js';
import type { AuthenticatedUser } from '../auth/current-user.decorator.js';
import type { CorrectionRequestStatus } from '../generated/prisma/enums.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { localDay } from '../reports/hours-summary.js';
import { planApproval } from './correction-plan.js';
import { overlapsAnotherSession } from './session-overlap.js';

const uuidSchema = z.uuid();
const MAX_LISTED = 500;

const REQUEST_FIELDS = {
  id: true,
  userId: true,
  date: true,
  clockIn: true,
  clockOut: true,
  reason: true,
  status: true,
  decisionComment: true,
  decidedById: true,
  decidedAt: true,
  createdAt: true,
} as const;

type StoredRequest = Prisma.CorrectionRequestGetPayload<{
  select: typeof REQUEST_FIELDS;
}>;

export interface CorrectionRequestView extends Omit<StoredRequest, 'date'> {
  date: string;
}

export interface NewCorrectionRequest {
  date: string;
  clockIn: Date;
  clockOut: Date;
  reason: string;
}

@Injectable()
export class CorrectionRequestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policy: AccessPolicyService,
  ) {}

  async list(
    actor: AuthenticatedUser,
    status?: CorrectionRequestStatus,
  ): Promise<CorrectionRequestView[]> {
    const scope: Prisma.CorrectionRequestWhereInput =
      actor.role === 'EMPLOYEE'
        ? { userId: actor.id }
        : {
            user: this.policy.visibleUsers(actor),
            userId: { not: actor.id },
          };
    const requests = await this.prisma.correctionRequest.findMany({
      where: { ...scope, ...(status ? { status } : {}) },
      orderBy: { createdAt: 'desc' },
      take: MAX_LISTED,
      select: REQUEST_FIELDS,
    });

    return requests.map(present);
  }

  async create(
    actor: AuthenticatedUser,
    request: NewCorrectionRequest,
  ): Promise<CorrectionRequestView> {
    const now = new Date();
    const { timezone } = await this.prisma.user.findUniqueOrThrow({
      where: { id: actor.id },
      select: { timezone: true },
    });

    if (request.clockOut > now) {
      throw new UnprocessableEntityException(
        'A correction cannot end in the future',
      );
    }

    if (localDate(request.clockIn, timezone) !== request.date) {
      throw new UnprocessableEntityException(
        'clockIn must fall on the requested date',
      );
    }

    const pending = await this.prisma.correctionRequest.findFirst({
      where: {
        userId: actor.id,
        date: storedDate(request.date),
        status: 'PENDING',
      },
      select: { id: true },
    });

    if (pending) {
      throw new ConflictException(
        'A correction request is already pending for this date',
      );
    }

    const created = await this.prisma.correctionRequest.create({
      data: {
        userId: actor.id,
        date: storedDate(request.date),
        clockIn: request.clockIn,
        clockOut: request.clockOut,
        reason: request.reason,
      },
      select: REQUEST_FIELDS,
    });

    return present(created);
  }

  async approve(
    actor: AuthenticatedUser,
    requestId: string,
    comment: string | null | undefined,
  ): Promise<CorrectionRequestView> {
    const request = await this.findDecidable(actor, requestId);
    const { timezone } = await this.prisma.user.findUniqueOrThrow({
      where: { id: request.userId },
      select: { timezone: true },
    });
    const dayStart = localDay(isoDate(request.date), timezone);
    const span = { clockIn: request.clockIn, clockOut: request.clockOut };

    const approved = await this.prisma.$transaction(async (tx) => {
      await this.claim(tx, actor, request.id, 'APPROVED', comment ?? null);

      const sessions = await tx.workSession.findMany({
        where: {
          userId: request.userId,
          clockIn: {
            gte: dayStart.toJSDate(),
            lt: dayStart.plus({ days: 1 }).toJSDate(),
          },
        },
        orderBy: { clockIn: 'asc' },
        select: { id: true, clockIn: true, clockOut: true },
      });

      let plan;
      try {
        plan = planApproval(sessions, span);
      } catch (error) {
        if (error instanceof RangeError) {
          throw new UnprocessableEntityException(error.message);
        }
        throw error;
      }

      if (
        await overlapsAnotherSession(
          tx,
          request.userId,
          span,
          sessions.map(({ id }) => id),
        )
      ) {
        throw new ConflictException(
          'The corrected day overlaps another session',
        );
      }

      const reason = `Demande de correction : ${request.reason}`;

      if (plan.kind === 'create') {
        const session = await tx.workSession.create({
          data: { userId: request.userId, ...span, source: 'MANUAL' },
          select: { id: true },
        });
        await tx.auditLog.create({
          data: {
            actorId: actor.id,
            action: 'work_session.created',
            entityType: 'work_session',
            entityId: session.id,
            after: times(span),
            reason,
          },
        });
      } else {
        for (const change of plan.changes) {
          await tx.workSession.update({
            where: { id: change.id },
            data: change.after,
          });
          await tx.auditLog.create({
            data: {
              actorId: actor.id,
              action: 'work_session.corrected',
              entityType: 'work_session',
              entityId: change.id,
              before: times(change.before),
              after: times(change.after),
              reason,
            },
          });
        }
      }

      return tx.correctionRequest.findUniqueOrThrow({
        where: { id: request.id },
        select: REQUEST_FIELDS,
      });
    });

    return present(approved);
  }

  async reject(
    actor: AuthenticatedUser,
    requestId: string,
    comment: string,
  ): Promise<CorrectionRequestView> {
    const request = await this.findDecidable(actor, requestId);

    const rejected = await this.prisma.$transaction(async (tx) => {
      await this.claim(tx, actor, request.id, 'REJECTED', comment);
      return tx.correctionRequest.findUniqueOrThrow({
        where: { id: request.id },
        select: REQUEST_FIELDS,
      });
    });

    return present(rejected);
  }

  private async findDecidable(
    actor: AuthenticatedUser,
    requestId: string,
  ): Promise<StoredRequest> {
    const request = uuidSchema.safeParse(requestId).success
      ? await this.prisma.correctionRequest.findUnique({
          where: { id: requestId },
          select: REQUEST_FIELDS,
        })
      : null;

    if (
      !request ||
      request.userId === actor.id ||
      !(await this.policy.canAccessUser(actor, request.userId))
    ) {
      throw new ForbiddenException(FORBIDDEN_MESSAGE);
    }

    return request;
  }

  private async claim(
    tx: Prisma.TransactionClient,
    actor: AuthenticatedUser,
    requestId: string,
    status: CorrectionRequestStatus,
    comment: string | null,
  ): Promise<void> {
    const { count } = await tx.correctionRequest.updateMany({
      where: { id: requestId, status: 'PENDING' },
      data: {
        status,
        decisionComment: comment,
        decidedById: actor.id,
        decidedAt: new Date(),
      },
    });

    if (count === 0) {
      throw new ConflictException(
        'This correction request has already been decided',
      );
    }
  }
}

function present(request: StoredRequest): CorrectionRequestView {
  return { ...request, date: isoDate(request.date) };
}

function storedDate(date: string): Date {
  return new Date(`${date}T00:00:00.000Z`);
}

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function localDate(instant: Date, timezone: string): string | null {
  return DateTime.fromJSDate(instant, { zone: timezone }).toISODate();
}

function times(span: { clockIn: Date; clockOut: Date | null }) {
  return {
    clockIn: span.clockIn.toISOString(),
    clockOut: span.clockOut?.toISOString() ?? null,
  };
}
