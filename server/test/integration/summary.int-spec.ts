import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { DateTime } from 'luxon';
import request from 'supertest';
import { AppModule } from '../../src/app.module.js';
import type { Role } from '../../src/generated/prisma/enums.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';

const PARIS = 'Europe/Paris';

function minutesPerDayInSql(
  prisma: PrismaService,
  userId: string,
  timezone: string,
  from: string,
  to: string,
) {
  return prisma.$queryRaw<{ date: string; minutes: number }[]>`
    WITH days AS (
      SELECT
        day::date AS day,
        (day::date)::timestamp AT TIME ZONE ${timezone} AS day_start,
        (day::date + 1)::timestamp AT TIME ZONE ${timezone} AS day_end
      FROM generate_series(${from}::date, ${to}::date, interval '1 day') AS day
    )
    SELECT
      to_char(days.day, 'YYYY-MM-DD') AS date,
      COALESCE(SUM(
        EXTRACT(EPOCH FROM
          LEAST(date_trunc('minute', w.clock_out), days.day_end)
          - GREATEST(date_trunc('minute', w.clock_in), days.day_start)
        ) / 60
      ) FILTER (WHERE w.id IS NOT NULL), 0)::int AS minutes
    FROM days
    LEFT JOIN work_sessions w
      ON w.user_id = ${userId}::uuid
      AND w.clock_out IS NOT NULL
      AND date_trunc('minute', w.clock_in) < days.day_end
      AND date_trunc('minute', w.clock_out) > days.day_start
    GROUP BY days.day
    ORDER BY days.day
  `;
}

function pseudoRandom(seed: number) {
  let state = seed;

  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
}

describe('Hours summary (integration)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const tokens: Record<string, string> = {};
  const ids: Record<string, string> = {};

  const summary = (target: string, query: string, who?: string) => {
    const pending = request(app.getHttpServer()).get(
      `/api/users/${ids[target] ?? target}/summary${query}`,
    );
    return who
      ? pending.set('Authorization', `Bearer ${tokens[who]}`)
      : pending;
  };
  const at = (local: string) =>
    DateTime.fromISO(local, { zone: PARIS }).toJSDate();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
    prisma = app.get(PrismaService);

    await prisma.$executeRawUnsafe(
      'TRUNCATE TABLE "users", "auth_attempts" CASCADE',
    );

    const people: [string, Role][] = [
      ['camille', 'EMPLOYEE'],
      ['karim', 'EMPLOYEE'],
      ['sophie', 'MANAGER'],
      ['nadia', 'MANAGER'],
      ['marc', 'ADMIN'],
    ];
    const jwt = app.get(JwtService);

    for (const [name, role] of people) {
      const user = await prisma.user.create({
        data: {
          firstName: name,
          lastName: 'Test',
          email: `${name}@trinitymarket.example`,
          role,
          contractMinutesPerWeek: 2100,
        },
      });
      ids[name] = user.id;
      tokens[name] = await jwt.signAsync({
        sub: user.id,
        role,
        sid: crypto.randomUUID(),
      });
    }

    const team = await prisma.team.create({
      data: { name: 'Service client', managerId: ids.sophie },
    });
    await prisma.teamMembership.create({
      data: { userId: ids.camille, teamId: team.id },
    });
  });

  beforeEach(async () => {
    await prisma.absence.deleteMany();
    await prisma.workSession.deleteMany();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('access', () => {
    const query = '?from=2026-12-07&to=2026-12-13';

    it('answers 401 without authentication', async () => {
      await summary('camille', query).expect(401);
    });

    it.each([
      ['an employee', 'camille', 'camille', 200],
      ['an employee', 'camille', 'karim', 403],
      ['a manager', 'sophie', 'camille', 200],
      ['a manager', 'nadia', 'camille', 403],
      ['an admin', 'marc', 'karim', 200],
    ])('lets %s (%s) read %s: %i', async (_who, who, target, status) => {
      await summary(target, query, who).expect(status);
    });

    it('answers 404 to an admin for an unknown user', async () => {
      await summary(
        '0199d8a0-0000-7000-8000-000000000000',
        query,
        'marc',
      ).expect(404);
    });

    it.each([
      ['without dates', ''],
      ['with a malformed date', '?from=2026-12-07&to=tomorrow'],
      ['with from after to', '?from=2026-12-13&to=2026-12-07'],
      ['with more than 366 days', '?from=2025-01-01&to=2026-12-31'],
      ['with an unknown granularity', `${query}&granularity=month`],
    ])('answers 422 %s', async (_case, badQuery) => {
      await summary('camille', badQuery, 'camille').expect(422);
    });
  });

  it('sums a week, flags open sessions and absences', async () => {
    const open = await prisma.workSession.create({
      data: { userId: ids.camille, clockIn: at('2026-12-11T08:00') },
    });
    await prisma.workSession.createMany({
      data: [
        { clockIn: at('2026-12-07T08:00'), clockOut: at('2026-12-07T16:00') },
        { clockIn: at('2026-12-08T22:00'), clockOut: at('2026-12-09T06:00') },
      ].map((session) => ({ ...session, userId: ids.camille })),
    });
    await prisma.absence.create({
      data: {
        userId: ids.camille,
        startDate: new Date('2026-12-10T00:00:00Z'),
        endDate: new Date('2026-12-10T00:00:00Z'),
        type: 'RTT',
      },
    });

    const response = await summary(
      'camille',
      '?from=2026-12-07&to=2026-12-13&granularity=week',
      'sophie',
    ).expect(200);

    expect(response.body).toEqual({
      timezone: PARIS,
      from: '2026-12-07',
      to: '2026-12-13',
      granularity: 'week',
      workedMinutes: 16 * 60,
      periods: [
        {
          start: '2026-12-07',
          end: '2026-12-13',
          partial: false,
          workedMinutes: 16 * 60,
          contractMinutes: 2100,
          deltaMinutes: 16 * 60 - 2100,
          absenceDays: 1,
        },
      ],
      openSessions: [{ id: open.id, clockIn: open.clockIn.toISOString() }],
    });
  });

  it('matches a calculation made by PostgreSQL over 6 weeks of irregular sessions', async () => {
    const random = pseudoRandom(42);
    const sessions: { userId: string; clockIn: Date; clockOut: Date }[] = [];
    let cursor = DateTime.fromISO('2026-10-12T00:00', { zone: PARIS });

    while (cursor < DateTime.fromISO('2026-11-22T00:00', { zone: PARIS })) {
      const clockIn = cursor.plus({ minutes: Math.floor(random() * 20 * 60) });
      const clockOut = clockIn.plus({
        minutes: 30 + Math.floor(random() * 11 * 60),
        seconds: Math.floor(random() * 60),
      });

      sessions.push({
        userId: ids.camille,
        clockIn: clockIn.toJSDate(),
        clockOut: clockOut.toJSDate(),
      });
      cursor = clockOut.plus({ minutes: 5 + Math.floor(random() * 14 * 60) });
    }

    await prisma.workSession.createMany({ data: sessions });

    const [response, expected] = await Promise.all([
      summary('camille', '?from=2026-10-12&to=2026-11-22', 'camille').expect(
        200,
      ),
      minutesPerDayInSql(
        prisma,
        ids.camille,
        PARIS,
        '2026-10-12',
        '2026-11-22',
      ),
    ]);

    expect(
      (response.body.periods as { date: string; workedMinutes: number }[]).map(
        ({ date, workedMinutes }) => ({ date, minutes: workedMinutes }),
      ),
    ).toEqual(expected);
    expect(expected.find(({ date }) => date === '2026-10-25')).toBeDefined();
  });
});
