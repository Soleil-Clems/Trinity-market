import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  Granularity,
  HoursSummary,
  localDay,
  summarizeHours,
} from './hours-summary.js';

export interface SummaryPeriod {
  from: string;
  to: string;
  granularity: Granularity;
}

const dateColumn = (date: string) => new Date(`${date}T00:00:00.000Z`);
const isoDate = (date: Date) => date.toISOString().slice(0, 10);

@Injectable()
export class SummaryService {
  constructor(private readonly prisma: PrismaService) {}

  async summary(userId: string, period: SummaryPeriod): Promise<HoursSummary> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { timezone: true, contractMinutesPerWeek: true },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const start = localDay(period.from, user.timezone).toJSDate();
    const end = localDay(period.to, user.timezone).plus({ days: 1 }).toJSDate();

    const [sessions, absences] = await Promise.all([
      this.prisma.workSession.findMany({
        where: {
          userId,
          clockIn: { lt: end },
          OR: [{ clockOut: null }, { clockOut: { gt: start } }],
        },
        orderBy: { clockIn: 'asc' },
        select: { id: true, clockIn: true, clockOut: true },
      }),
      this.prisma.absence.findMany({
        where: {
          userId,
          startDate: { lte: dateColumn(period.to) },
          endDate: { gte: dateColumn(period.from) },
        },
        select: { startDate: true, endDate: true, type: true },
      }),
    ]);

    return summarizeHours({
      ...period,
      timezone: user.timezone,
      contractMinutesPerWeek: user.contractMinutesPerWeek,
      sessions,
      absences: absences.map((absence) => ({
        type: absence.type,
        startDate: isoDate(absence.startDate),
        endDate: isoDate(absence.endDate),
      })),
    });
  }
}
