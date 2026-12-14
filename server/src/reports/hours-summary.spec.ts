import { DateTime } from 'luxon';
import {
  DayTotal,
  SummaryInput,
  summarizeHours,
  WeekTotal,
} from './hours-summary.js';

const PARIS = 'Europe/Paris';
const CONTRACT_35H = 35 * 60;

const at = (local: string, zone = PARIS) =>
  DateTime.fromISO(local, { zone }).toJSDate();

let nextId = 0;
const session = (clockIn: string, clockOut: string | null, zone = PARIS) => ({
  id: `session-${++nextId}`,
  clockIn: at(clockIn, zone),
  clockOut: clockOut ? at(clockOut, zone) : null,
});

function input(overrides: Partial<SummaryInput>): SummaryInput {
  return {
    timezone: PARIS,
    contractMinutesPerWeek: CONTRACT_35H,
    from: '2026-12-07',
    to: '2026-12-13',
    granularity: 'day',
    sessions: [],
    absences: [],
    ...overrides,
  };
}

const minutesByDay = (periods: DayTotal[] | WeekTotal[]) =>
  Object.fromEntries(
    (periods as DayTotal[]).map(({ date, workedMinutes }) => [
      date,
      workedMinutes,
    ]),
  );

describe('summarizeHours', () => {
  it('returns every day of an empty period at zero', () => {
    const summary = summarizeHours(input({}));

    expect(summary.workedMinutes).toBe(0);
    expect(summary.openSessions).toEqual([]);
    expect(summary.periods).toHaveLength(7);
    expect(summary.periods[0]).toEqual({
      date: '2026-12-07',
      workedMinutes: 0,
      absence: null,
    });
  });

  it('adds up several sessions of the same day', () => {
    const summary = summarizeHours(
      input({
        sessions: [
          session('2026-12-07T08:00', '2026-12-07T12:00'),
          session('2026-12-07T13:00', '2026-12-07T17:30'),
        ],
      }),
    );

    expect(minutesByDay(summary.periods)['2026-12-07']).toBe(8.5 * 60);
    expect(summary.workedMinutes).toBe(8.5 * 60);
  });

  it('splits a session across midnight over the two local days', () => {
    const summary = summarizeHours(
      input({ sessions: [session('2026-12-08T22:00', '2026-12-09T06:00')] }),
    );

    expect(minutesByDay(summary.periods)).toMatchObject({
      '2026-12-08': 2 * 60,
      '2026-12-09': 6 * 60,
    });
  });

  it('cuts days at local midnight, not at UTC midnight', () => {
    const summary = summarizeHours(
      input({
        sessions: [
          {
            id: 'utc',
            clockIn: new Date('2026-12-07T22:30:00Z'),
            clockOut: new Date('2026-12-08T01:00:00Z'),
          },
        ],
      }),
    );

    expect(minutesByDay(summary.periods)).toMatchObject({
      '2026-12-07': 30,
      '2026-12-08': 120,
    });
  });

  it('uses the time zone of the employee', () => {
    const zone = 'America/New_York';
    const summary = summarizeHours(
      input({
        timezone: zone,
        sessions: [session('2026-12-08T20:00', '2026-12-09T02:00', zone)],
      }),
    );

    expect(minutesByDay(summary.periods)).toMatchObject({
      '2026-12-08': 4 * 60,
      '2026-12-09': 2 * 60,
    });
  });

  describe('daylight saving time', () => {
    it('counts 23 hours for a whole day in spring', () => {
      const summary = summarizeHours(
        input({
          from: '2026-03-29',
          to: '2026-03-29',
          sessions: [session('2026-03-29T00:00', '2026-03-30T00:00')],
        }),
      );

      expect(summary.workedMinutes).toBe(23 * 60);
    });

    it('counts 25 hours for a whole day in autumn', () => {
      const summary = summarizeHours(
        input({
          from: '2026-10-25',
          to: '2026-10-25',
          sessions: [session('2026-10-25T00:00', '2026-10-26T00:00')],
        }),
      );

      expect(summary.workedMinutes).toBe(25 * 60);
    });

    it('counts the real duration of a night shift when the clocks go back', () => {
      const summary = summarizeHours(
        input({
          from: '2026-10-24',
          to: '2026-10-25',
          sessions: [session('2026-10-24T22:00', '2026-10-25T06:00')],
        }),
      );

      expect(minutesByDay(summary.periods)).toEqual({
        '2026-10-24': 2 * 60,
        '2026-10-25': 7 * 60,
      });
    });
  });

  describe('open sessions', () => {
    it('leaves them out of the totals and lists them', () => {
      const open = session('2026-12-09T08:00', null);
      const summary = summarizeHours(
        input({
          sessions: [session('2026-12-08T08:00', '2026-12-08T16:00'), open],
        }),
      );

      expect(summary.workedMinutes).toBe(8 * 60);
      expect(summary.openSessions).toEqual([
        { id: open.id, clockIn: open.clockIn },
      ]);
    });

    it('ignores an open session started after the period', () => {
      const summary = summarizeHours(
        input({ sessions: [session('2026-12-14T08:00', null)] }),
      );

      expect(summary.openSessions).toEqual([]);
    });
  });

  it('only counts the part of a session inside the period', () => {
    const summary = summarizeHours(
      input({
        from: '2026-12-08',
        to: '2026-12-08',
        sessions: [
          session('2026-12-07T22:00', '2026-12-08T02:00'),
          session('2026-12-08T23:00', '2026-12-09T01:00'),
        ],
      }),
    );

    expect(summary.periods).toHaveLength(1);
    expect(summary.workedMinutes).toBe(2 * 60 + 60);
  });

  it('counts whole minutes, like a time clock', () => {
    const summary = summarizeHours(
      input({
        sessions: [
          {
            id: 'seconds',
            clockIn: at('2026-12-07T08:00:59'),
            clockOut: at('2026-12-07T16:00:01'),
          },
        ],
      }),
    );

    expect(summary.workedMinutes).toBe(8 * 60);
  });

  it('marks the days of an absence', () => {
    const summary = summarizeHours(
      input({
        absences: [
          {
            startDate: '2026-12-10',
            endDate: '2026-12-11',
            type: 'PAID_LEAVE',
          },
        ],
      }),
    );

    expect(
      (summary.periods as DayTotal[]).map(({ absence }) => absence),
    ).toEqual([null, null, null, 'PAID_LEAVE', 'PAID_LEAVE', null, null]);
  });

  describe('weeks', () => {
    const fullWeek = Array.from({ length: 5 }, (_, index) =>
      session(
        `2026-12-${String(7 + index).padStart(2, '0')}T08:00`,
        `2026-12-${String(7 + index).padStart(2, '0')}T16:12`,
      ),
    );

    it('gives the gap to the contract on a complete week, Monday to Sunday', () => {
      const summary = summarizeHours(
        input({ granularity: 'week', sessions: fullWeek }),
      );

      expect(summary.periods).toEqual([
        {
          start: '2026-12-07',
          end: '2026-12-13',
          partial: false,
          workedMinutes: 5 * 492,
          contractMinutes: CONTRACT_35H,
          deltaMinutes: 5 * 492 - CONTRACT_35H,
          absenceDays: 0,
        },
      ]);
    });

    it('gives no gap on a partial week', () => {
      const summary = summarizeHours(
        input({
          granularity: 'week',
          from: '2026-12-09',
          to: '2026-12-15',
          sessions: fullWeek,
        }),
      );

      expect(summary.periods).toEqual([
        expect.objectContaining({
          start: '2026-12-09',
          end: '2026-12-13',
          partial: true,
          workedMinutes: 3 * 492,
          deltaMinutes: null,
        }),
        expect.objectContaining({
          start: '2026-12-14',
          end: '2026-12-15',
          partial: true,
          workedMinutes: 0,
          deltaMinutes: null,
        }),
      ]);
    });

    it('counts the absence days of the week without changing the gap', () => {
      const summary = summarizeHours(
        input({
          granularity: 'week',
          absences: [
            { startDate: '2026-12-07', endDate: '2026-12-08', type: 'RTT' },
          ],
        }),
      );

      expect(summary.periods[0]).toMatchObject({
        absenceDays: 2,
        workedMinutes: 0,
        deltaMinutes: -CONTRACT_35H,
      });
    });

    it('counts a week with the autumn time change as one week', () => {
      const summary = summarizeHours(
        input({ granularity: 'week', from: '2026-10-19', to: '2026-10-25' }),
      );

      expect(summary.periods).toHaveLength(1);
      expect(summary.periods[0]).toMatchObject({ partial: false });
    });
  });

  it('rejects an unknown time zone', () => {
    expect(() => summarizeHours(input({ timezone: 'Mars/Olympus' }))).toThrow(
      RangeError,
    );
  });
});
