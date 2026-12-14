import { DateTime } from 'luxon';
import type { AbsenceType } from '../generated/prisma/enums.js';

const MINUTE_MS = 60 * 1000;

export type Granularity = 'day' | 'week';

export interface SummarySession {
  id: string;
  clockIn: Date;
  clockOut: Date | null;
}

export interface SummaryAbsence {
  startDate: string;
  endDate: string;
  type: AbsenceType;
}

export interface SummaryInput {
  timezone: string;
  contractMinutesPerWeek: number;
  from: string;
  to: string;
  granularity: Granularity;
  sessions: SummarySession[];
  absences: SummaryAbsence[];
}

export interface DayTotal {
  date: string;
  workedMinutes: number;
  absence: AbsenceType | null;
}

export interface WeekTotal {
  start: string;
  end: string;
  partial: boolean;
  workedMinutes: number;
  contractMinutes: number;
  deltaMinutes: number | null;
  absenceDays: number;
}

export interface HoursSummary {
  timezone: string;
  from: string;
  to: string;
  granularity: Granularity;
  workedMinutes: number;
  periods: DayTotal[] | WeekTotal[];
  openSessions: { id: string; clockIn: Date }[];
}

export function localDay(date: string, timezone: string): DateTime {
  const day = DateTime.fromISO(date, { zone: timezone }).startOf('day');

  if (!day.isValid) {
    throw new RangeError(`Invalid date ${date} in time zone ${timezone}`);
  }

  return day;
}

function toMinute(date: Date): number {
  return Math.floor(date.getTime() / MINUTE_MS);
}

function workedMinutesByDay(input: SummaryInput): Map<string, number> {
  const rangeStart = localDay(input.from, input.timezone);
  const rangeEnd = localDay(input.to, input.timezone).plus({ days: 1 });
  const minutes = new Map<string, number>();

  for (const session of input.sessions) {
    if (!session.clockOut) {
      continue;
    }

    const start = Math.max(
      toMinute(session.clockIn),
      rangeStart.toMillis() / MINUTE_MS,
    );
    const end = Math.min(
      toMinute(session.clockOut),
      rangeEnd.toMillis() / MINUTE_MS,
    );

    if (start >= end) {
      continue;
    }

    let day = DateTime.fromMillis(start * MINUTE_MS, {
      zone: input.timezone,
    }).startOf('day');

    while (day.toMillis() / MINUTE_MS < end) {
      const next = day.plus({ days: 1 });
      const overlap =
        Math.min(end, next.toMillis() / MINUTE_MS) -
        Math.max(start, day.toMillis() / MINUTE_MS);
      const key = day.toISODate()!;

      minutes.set(key, (minutes.get(key) ?? 0) + overlap);
      day = next;
    }
  }

  return minutes;
}

function absenceOn(
  date: string,
  absences: SummaryAbsence[],
): AbsenceType | null {
  return (
    absences.find(
      (absence) => absence.startDate <= date && date <= absence.endDate,
    )?.type ?? null
  );
}

function days(input: SummaryInput): DayTotal[] {
  const worked = workedMinutesByDay(input);
  const last = localDay(input.to, input.timezone);
  const result: DayTotal[] = [];

  for (
    let day = localDay(input.from, input.timezone);
    day <= last;
    day = day.plus({ days: 1 })
  ) {
    const date = day.toISODate()!;

    result.push({
      date,
      workedMinutes: worked.get(date) ?? 0,
      absence: absenceOn(date, input.absences),
    });
  }

  return result;
}

function weeks(input: SummaryInput, dayTotals: DayTotal[]): WeekTotal[] {
  const byWeek = new Map<string, DayTotal[]>();

  for (const day of dayTotals) {
    const week = localDay(day.date, input.timezone)
      .startOf('week')
      .toISODate()!;

    byWeek.set(week, [...(byWeek.get(week) ?? []), day]);
  }

  return [...byWeek.values()].map((weekDays) => {
    const workedMinutes = weekDays.reduce(
      (sum, day) => sum + day.workedMinutes,
      0,
    );
    const partial = weekDays.length < 7;

    return {
      start: weekDays[0].date,
      end: weekDays[weekDays.length - 1].date,
      partial,
      workedMinutes,
      contractMinutes: input.contractMinutesPerWeek,
      deltaMinutes: partial
        ? null
        : workedMinutes - input.contractMinutesPerWeek,
      absenceDays: weekDays.filter((day) => day.absence !== null).length,
    };
  });
}

export function summarizeHours(input: SummaryInput): HoursSummary {
  const dayTotals = days(input);
  const rangeEnd = localDay(input.to, input.timezone).plus({ days: 1 });

  return {
    timezone: input.timezone,
    from: input.from,
    to: input.to,
    granularity: input.granularity,
    workedMinutes: dayTotals.reduce((sum, day) => sum + day.workedMinutes, 0),
    periods: input.granularity === 'week' ? weeks(input, dayTotals) : dayTotals,
    openSessions: input.sessions
      .filter(
        (session) =>
          session.clockOut === null &&
          session.clockIn.getTime() < rangeEnd.toMillis(),
      )
      .map(({ id, clockIn }) => ({ id, clockIn })),
  };
}
