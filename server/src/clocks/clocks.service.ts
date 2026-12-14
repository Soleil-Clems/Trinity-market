import {
  ConflictException,
  ForbiddenException,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common';
import { z } from 'zod';
import { AccessPolicyService } from '../auth/access/access-policy.service.js';
import { FORBIDDEN_MESSAGE } from '../auth/access/roles.guard.js';
import type { AuthenticatedUser } from '../auth/current-user.decorator.js';
import type { ClockSource } from '../generated/prisma/enums.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  ClockState,
  describeClock,
  isDoubleClick,
  isForgotten,
} from './clock-state.js';
import { MAX_RANGE_DAYS } from './dto/sessions.dto.js';
import { overlapsAnotherSession } from './session-overlap.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_RANGE_DAYS = 31;
const uuidSchema = z.uuid();

const SESSION_FIELDS = {
  id: true,
  userId: true,
  clockIn: true,
  clockOut: true,
  source: true,
} as const;

export interface SessionView {
  id: string;
  userId: string;
  clockIn: Date;
  clockOut: Date | null;
  source: ClockSource;
  forgotten: boolean;
}

export interface SessionList {
  from: Date;
  to: Date;
  sessions: SessionView[];
}

export interface ManualSession {
  userId: string;
  clockIn: Date;
  clockOut?: Date | null;
  reason: string;
}

export interface SessionCorrection {
  clockIn?: Date;
  clockOut?: Date;
  reason: string;
}

@Injectable()
export class ClocksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policy: AccessPolicyService,
  ) {}

  async current(userId: string, now = new Date()): Promise<ClockState> {
    const open = await this.prisma.workSession.findFirst({
      where: { userId, clockOut: null },
      select: { id: true, clockIn: true },
    });

    return describeClock(open, now);
  }

  async toggle(userId: string): Promise<ClockState> {
    const now = new Date();
    const open = await this.prisma.workSession.findFirst({
      where: { userId, clockOut: null },
      select: { id: true, clockIn: true },
    });

    if (open) {
      if (!isDoubleClick(open.clockIn, now)) {
        await this.prisma.workSession.updateMany({
          where: { id: open.id, clockOut: null },
          data: { clockOut: now },
        });
      }

      return this.current(userId, now);
    }

    const last = await this.prisma.workSession.findFirst({
      where: { userId },
      orderBy: { clockIn: 'desc' },
      select: { clockOut: true },
    });

    if (!isDoubleClick(last?.clockOut ?? null, now)) {
      await this.openSession(userId, now);
    }

    return this.current(userId, now);
  }

  async list(
    userId: string,
    period: { from?: Date; to?: Date },
  ): Promise<SessionList> {
    const now = new Date();
    const to = period.to ?? now;
    const from =
      period.from ?? new Date(to.getTime() - DEFAULT_RANGE_DAYS * DAY_MS);

    if (to.getTime() - from.getTime() > MAX_RANGE_DAYS * DAY_MS) {
      throw new UnprocessableEntityException(
        `The period cannot exceed ${MAX_RANGE_DAYS} days`,
      );
    }

    const sessions = await this.prisma.workSession.findMany({
      where: {
        userId,
        clockIn: { lt: to },
        OR: [{ clockOut: null }, { clockOut: { gt: from } }],
      },
      orderBy: { clockIn: 'asc' },
      select: SESSION_FIELDS,
    });

    return {
      from,
      to,
      sessions: sessions.map((session) => this.view(session, now)),
    };
  }

  async correct(
    actor: AuthenticatedUser,
    sessionId: string,
    correction: SessionCorrection,
  ): Promise<SessionView> {
    const now = new Date();
    const session = uuidSchema.safeParse(sessionId).success
      ? await this.prisma.workSession.findUnique({
          where: { id: sessionId },
          select: SESSION_FIELDS,
        })
      : null;

    if (
      !session ||
      session.userId === actor.id ||
      !(await this.policy.canAccessUser(actor, session.userId))
    ) {
      throw new ForbiddenException(FORBIDDEN_MESSAGE);
    }

    const clockIn = correction.clockIn ?? session.clockIn;
    const clockOut = correction.clockOut ?? session.clockOut;

    if (clockIn > now || (clockOut && clockOut > now)) {
      throw new UnprocessableEntityException(
        'A session cannot end or start in the future',
      );
    }

    if (clockOut && clockOut <= clockIn) {
      throw new UnprocessableEntityException('clockOut must be after clockIn');
    }

    if (
      await overlapsAnotherSession(
        this.prisma,
        session.userId,
        { clockIn, clockOut },
        [session.id],
      )
    ) {
      throw new ConflictException(
        'The corrected session overlaps another session',
      );
    }

    const [updated] = await this.prisma.$transaction([
      this.prisma.workSession.update({
        where: { id: session.id },
        data: { clockIn, clockOut },
        select: SESSION_FIELDS,
      }),
      this.prisma.auditLog.create({
        data: {
          actorId: actor.id,
          action: 'work_session.corrected',
          entityType: 'work_session',
          entityId: session.id,
          before: this.times(session),
          after: this.times({ clockIn, clockOut }),
          reason: correction.reason,
        },
      }),
    ]);

    return this.view(updated, now);
  }

  async create(
    actor: AuthenticatedUser,
    session: ManualSession,
  ): Promise<SessionView> {
    const now = new Date();
    const clockOut = session.clockOut ?? null;

    if (
      session.userId === actor.id ||
      !(await this.policy.canAccessUser(actor, session.userId))
    ) {
      throw new ForbiddenException(FORBIDDEN_MESSAGE);
    }

    if (session.clockIn > now || (clockOut && clockOut > now)) {
      throw new UnprocessableEntityException(
        'A session cannot end or start in the future',
      );
    }

    if (
      await overlapsAnotherSession(
        this.prisma,
        session.userId,
        { clockIn: session.clockIn, clockOut },
        [],
      )
    ) {
      throw new ConflictException('The session overlaps another session');
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.workSession.create({
        data: {
          userId: session.userId,
          clockIn: session.clockIn,
          clockOut,
          source: 'MANUAL',
        },
        select: SESSION_FIELDS,
      });
      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: 'work_session.created',
          entityType: 'work_session',
          entityId: row.id,
          after: this.times(row),
          reason: session.reason,
        },
      });
      return row;
    });

    return this.view(created, now);
  }

  private async openSession(userId: string, now: Date): Promise<void> {
    try {
      await this.prisma.workSession.create({
        data: { userId, clockIn: now, source: 'WEB' },
      });
    } catch (error) {
      if (!(
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      )) {
        throw error;
      }
    }
  }

  private view(
    session: Omit<SessionView, 'forgotten'>,
    now: Date,
  ): SessionView {
    return { ...session, forgotten: isForgotten(session, now) };
  }

  private times(session: { clockIn: Date; clockOut: Date | null }) {
    return {
      clockIn: session.clockIn.toISOString(),
      clockOut: session.clockOut?.toISOString() ?? null,
    };
  }
}
