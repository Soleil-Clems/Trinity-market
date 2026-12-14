import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../src/app.module.js';
import type { Role } from '../../src/generated/prisma/enums.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';

const HOUR = 60 * 60 * 1000;
const hoursAgo = (hours: number) => new Date(Date.now() - hours * HOUR);

describe('Clocks (integration)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const tokens: Record<string, string> = {};
  const ids: Record<string, string> = {};

  const http = () => request(app.getHttpServer());
  const as = (pending: request.Test, who?: string) =>
    who ? pending.set('Authorization', `Bearer ${tokens[who]}`) : pending;
  const openSession = (who: string, clockIn: Date) =>
    prisma.workSession.create({ data: { userId: ids[who], clockIn } });
  const closedSession = (who: string, clockIn: Date, clockOut: Date) =>
    prisma.workSession.create({
      data: { userId: ids[who], clockIn, clockOut },
    });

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

    const customerService = await prisma.team.create({
      data: { name: 'Service client', managerId: ids.sophie },
    });
    const warehouse = await prisma.team.create({
      data: { name: 'Entrepôt', managerId: ids.nadia },
    });

    await prisma.teamMembership.createMany({
      data: [
        { userId: ids.camille, teamId: customerService.id },
        { userId: ids.karim, teamId: warehouse.id },
        { userId: ids.sophie, teamId: warehouse.id },
      ],
    });
  });

  beforeEach(async () => {
    await prisma.auditLog.deleteMany();
    await prisma.workSession.deleteMany();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('GET /api/me/clock', () => {
    it('answers 401 without authentication', async () => {
      await http().get('/api/me/clock').expect(401);
    });

    it('is OUT without an open session', async () => {
      const response = await as(http().get('/api/me/clock'), 'camille').expect(
        200,
      );

      expect(response.body).toEqual({ status: 'OUT' });
    });

    it('flags a session open for 13 hours or more without closing it', async () => {
      const session = await openSession('camille', hoursAgo(14));

      const response = await as(http().get('/api/me/clock'), 'camille').expect(
        200,
      );

      expect(response.body).toEqual({
        status: 'IN',
        sessionId: session.id,
        since: session.clockIn.toISOString(),
        forgotten: true,
      });
      await expect(
        prisma.workSession.findUniqueOrThrow({ where: { id: session.id } }),
      ).resolves.toMatchObject({ clockOut: null });
    });
  });

  describe('POST /api/me/clock', () => {
    const clock = (who?: string, body?: object) =>
      as(http().post('/api/me/clock').send(body), who);

    it('answers 401 without authentication', async () => {
      await clock().expect(401);
    });

    it('opens a session at the server time and ignores a time sent by the client', async () => {
      const before = Date.now();
      const response = await clock('camille', {
        clockIn: '2020-01-01T08:00:00.000Z',
      }).expect(200);
      const after = Date.now();

      expect(response.body).toMatchObject({ status: 'IN', forgotten: false });
      const since = new Date(response.body.since as string).getTime();
      expect(since).toBeGreaterThanOrEqual(before);
      expect(since).toBeLessThanOrEqual(after);
    });

    it('closes the open session', async () => {
      const session = await openSession('camille', hoursAgo(3));

      const response = await clock('camille').expect(200);

      expect(response.body).toEqual({ status: 'OUT' });
      const closed = await prisma.workSession.findUniqueOrThrow({
        where: { id: session.id },
      });
      expect(Date.now() - closed.clockOut!.getTime()).toBeLessThan(5000);
    });

    it('ignores a double click right after clocking in', async () => {
      await clock('camille').expect(200);
      const response = await clock('camille').expect(200);

      expect(response.body).toMatchObject({ status: 'IN' });
      await expect(
        prisma.workSession.count({ where: { userId: ids.camille } }),
      ).resolves.toBe(1);
    });

    it('ignores a double click right after clocking out', async () => {
      await openSession('camille', hoursAgo(3));

      await clock('camille').expect(200);
      const response = await clock('camille').expect(200);

      expect(response.body).toEqual({ status: 'OUT' });
      await expect(
        prisma.workSession.count({ where: { userId: ids.camille } }),
      ).resolves.toBe(1);
    });

    it('never opens two sessions, even with simultaneous requests', async () => {
      const responses = await Promise.all(
        Array.from({ length: 5 }, () => clock('camille')),
      );

      expect(responses.map(({ status }) => status)).toEqual([
        200, 200, 200, 200, 200,
      ]);
      await expect(
        prisma.workSession.count({
          where: { userId: ids.camille, clockOut: null },
        }),
      ).resolves.toBe(1);
    });

    it('is refused by the database if a second open session is forced', async () => {
      await openSession('camille', hoursAgo(2));

      await expect(openSession('camille', hoursAgo(1))).rejects.toMatchObject({
        code: 'P2002',
      });
    });
  });

  describe('GET /api/users/{id}/sessions', () => {
    const list = (target: string, who?: string, query = '') =>
      as(http().get(`/api/users/${ids[target]}/sessions${query}`), who);

    it('answers 401 without authentication', async () => {
      await list('camille').expect(401);
    });

    it.each([
      ['an employee', 'camille', 'camille', 200],
      ['an employee', 'camille', 'karim', 403],
      ['a manager', 'sophie', 'camille', 200],
      ['a manager', 'nadia', 'camille', 403],
      ['an admin', 'marc', 'karim', 200],
    ])('lets %s (%s) read %s: %i', async (_who, who, target, status) => {
      await list(target, who).expect(status);
    });

    it('stores a session across midnight and lists it on both days', async () => {
      const session = await closedSession(
        'camille',
        new Date('2026-12-01T22:00:00.000Z'),
        new Date('2026-12-02T02:00:00.000Z'),
      );

      for (const query of [
        '?from=2026-12-01T00:00:00Z&to=2026-12-02T00:00:00Z',
        '?from=2026-12-02T00:00:00Z&to=2026-12-03T00:00:00Z',
      ]) {
        const response = await list('camille', 'camille', query).expect(200);

        expect(response.body.sessions).toEqual([
          {
            id: session.id,
            userId: ids.camille,
            clockIn: '2026-12-01T22:00:00.000Z',
            clockOut: '2026-12-02T02:00:00.000Z',
            source: 'WEB',
            forgotten: false,
          },
        ]);
      }
    });

    it('leaves out sessions outside the period', async () => {
      await closedSession(
        'camille',
        new Date('2026-11-01T08:00:00.000Z'),
        new Date('2026-11-01T16:00:00.000Z'),
      );

      const response = await list(
        'camille',
        'camille',
        '?from=2026-12-01T00:00:00Z&to=2026-12-02T00:00:00Z',
      ).expect(200);

      expect(response.body.sessions).toEqual([]);
    });

    it.each([
      ['a malformed date', '?from=yesterday'],
      ['from after to', '?from=2026-12-02T00:00:00Z&to=2026-12-01T00:00:00Z'],
      [
        'more than 366 days',
        '?from=2025-01-01T00:00:00Z&to=2026-12-01T00:00:00Z',
      ],
    ])('answers 422 for %s', async (_case, query) => {
      await list('camille', 'camille', query).expect(422);
    });
  });

  describe('PATCH /api/sessions/{id}', () => {
    const correct = (sessionId: string, body: object, who?: string) =>
      as(http().patch(`/api/sessions/${sessionId}`).send(body), who);
    const forgottenSession = () => openSession('camille', hoursAgo(20));
    const fix = (clockIn: Date) => ({
      clockOut: new Date(clockIn.getTime() + 8 * HOUR).toISOString(),
      reason: 'Départ oublié, confirmé par mail',
    });

    it('answers 401 without authentication', async () => {
      const session = await forgottenSession();

      await correct(session.id, fix(session.clockIn)).expect(401);
    });

    it('closes a forgotten session and records who, when, before, after and why', async () => {
      const session = await forgottenSession();
      const body = fix(session.clockIn);

      const response = await correct(session.id, body, 'sophie').expect(200);

      expect(response.body).toMatchObject({
        id: session.id,
        clockIn: session.clockIn.toISOString(),
        clockOut: body.clockOut,
        forgotten: false,
      });
      const [entry] = await prisma.auditLog.findMany({
        where: { entityId: session.id },
      });
      expect(entry).toMatchObject({
        actorId: ids.sophie,
        action: 'work_session.corrected',
        entityType: 'work_session',
        before: { clockIn: session.clockIn.toISOString(), clockOut: null },
        after: {
          clockIn: session.clockIn.toISOString(),
          clockOut: body.clockOut,
        },
        reason: body.reason,
      });
      expect(Date.now() - entry.createdAt.getTime()).toBeLessThan(5000);
    });

    it.each([
      ['an employee', 'camille'],
      ['a manager of another team', 'nadia'],
    ])('answers 403 to %s', async (_who, who) => {
      const session = await forgottenSession();

      await correct(session.id, fix(session.clockIn), who).expect(403);
      await expect(prisma.auditLog.count()).resolves.toBe(0);
    });

    it('lets an admin correct anyone', async () => {
      const session = await forgottenSession();

      await correct(session.id, fix(session.clockIn), 'marc').expect(200);
    });

    it('answers 403 to a manager correcting their own session', async () => {
      const session = await openSession('sophie', hoursAgo(20));

      await correct(session.id, fix(session.clockIn), 'sophie').expect(403);
    });

    it('answers 403 for an unknown or malformed id', async () => {
      const session = await forgottenSession();

      await correct(
        '0199d8a0-0000-7000-8000-000000000000',
        fix(session.clockIn),
        'sophie',
      ).expect(403);
      await correct('not-a-uuid', fix(session.clockIn), 'sophie').expect(403);
    });

    it.each([
      [
        'without a reason',
        (clockIn: Date) => ({ ...fix(clockIn), reason: '' }),
      ],
      ['without any time', () => ({ reason: 'Oubli' })],
      [
        'with a departure before the arrival',
        (clockIn: Date) => ({
          clockOut: new Date(clockIn.getTime() - HOUR).toISOString(),
          reason: 'Oubli',
        }),
      ],
      [
        'with a departure in the future',
        () => ({
          clockOut: new Date(Date.now() + HOUR).toISOString(),
          reason: 'Oubli',
        }),
      ],
    ])('answers 422 %s', async (_case, build) => {
      const session = await forgottenSession();

      await correct(session.id, build(session.clockIn), 'sophie').expect(422);
      await expect(prisma.auditLog.count()).resolves.toBe(0);
    });

    it('answers 409 when the correction overlaps another session', async () => {
      await closedSession('camille', hoursAgo(30), hoursAgo(25));
      const session = await forgottenSession();

      await correct(
        session.id,
        { clockIn: hoursAgo(26).toISOString(), reason: 'Arrivée corrigée' },
        'sophie',
      ).expect(409);
      await expect(prisma.auditLog.count()).resolves.toBe(0);
    });
  });
});
