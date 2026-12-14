import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { DateTime } from 'luxon';
import request from 'supertest';
import { AppModule } from '../../src/app.module.js';
import type { Role } from '../../src/generated/prisma/enums.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';

const ZONE = 'Europe/Paris';
const day = DateTime.now().setZone(ZONE).minus({ days: 3 }).startOf('day');
const DATE = day.toISODate()!;
const at = (time: string) =>
  DateTime.fromISO(`${DATE}T${time}`, { zone: ZONE }).toUTC().toISO()!;

describe('Correction requests (integration)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const tokens: Record<string, string> = {};
  const ids: Record<string, string> = {};

  const http = () => request(app.getHttpServer());
  const as = (pending: request.Test, who?: string) =>
    who ? pending.set('Authorization', `Bearer ${tokens[who]}`) : pending;
  const ask = (who: string, body: Record<string, unknown> = {}) =>
    as(http().post('/api/correction-requests'), who).send({
      date: DATE,
      clockIn: at('08:00'),
      clockOut: at('17:00'),
      reason: 'Départ oublié',
      ...body,
    });
  const pending = async (who: string) => {
    const response = await ask(who).expect(201);
    return response.body.id as string;
  };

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
          timezone: ZONE,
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
    await prisma.correctionRequest.deleteMany();
    await prisma.workSession.deleteMany();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('POST /api/correction-requests', () => {
    it('answers 401 without authentication', async () => {
      await http().post('/api/correction-requests').send({}).expect(401);
    });

    it('records a pending request for the requester', async () => {
      const response = await ask('camille').expect(201);

      expect(response.body).toMatchObject({
        userId: ids.camille,
        date: DATE,
        clockIn: at('08:00'),
        clockOut: at('17:00'),
        reason: 'Départ oublié',
        status: 'PENDING',
        decidedById: null,
      });
    });

    it('accepts only one pending request per day', async () => {
      await pending('camille');

      await ask('camille').expect(409);
    });

    it.each([
      ['a missing reason', { reason: '' }],
      ['a departure before the arrival', { clockOut: at('07:00') }],
      [
        'an arrival on another day',
        { date: day.minus({ days: 1 }).toISODate() },
      ],
      [
        'a departure in the future',
        {
          date: DateTime.now().setZone(ZONE).toISODate(),
          clockIn: DateTime.now().minus({ hours: 1 }).toUTC().toISO(),
          clockOut: DateTime.now().plus({ hours: 1 }).toUTC().toISO(),
        },
      ],
    ])('answers 422 for %s', async (_case, body) => {
      await ask('camille', body).expect(422);
    });
  });

  describe('GET /api/correction-requests', () => {
    it('answers 401 without authentication', async () => {
      await http().get('/api/correction-requests').expect(401);
    });

    it('shows an employee only their own requests', async () => {
      await pending('camille');
      await pending('karim');

      const response = await as(
        http().get('/api/correction-requests'),
        'camille',
      ).expect(200);

      expect(response.body.map((r: { userId: string }) => r.userId)).toEqual([
        ids.camille,
      ]);
    });

    it('shows a manager the requests of their teams but not their own', async () => {
      await pending('camille');
      await pending('karim');
      await pending('sophie');

      const response = await as(
        http().get('/api/correction-requests?status=PENDING'),
        'sophie',
      ).expect(200);

      expect(response.body.map((r: { userId: string }) => r.userId)).toEqual([
        ids.camille,
      ]);
    });

    it('shows an admin everyone else', async () => {
      await pending('camille');
      await pending('karim');

      const response = await as(
        http().get('/api/correction-requests'),
        'marc',
      ).expect(200);

      expect(response.body).toHaveLength(2);
    });

    it('answers 422 for an unknown status', async () => {
      await as(
        http().get('/api/correction-requests?status=LOST'),
        'sophie',
      ).expect(422);
    });
  });

  describe('POST /api/correction-requests/{id}/approve', () => {
    const approve = (id: string, who?: string) =>
      as(http().post(`/api/correction-requests/${id}/approve`), who).send({});

    it('answers 401 without authentication', async () => {
      await approve(crypto.randomUUID()).expect(401);
    });

    it('answers 403 to an employee', async () => {
      await approve(await pending('camille'), 'karim').expect(403);
    });

    it('answers 403 outside the manager teams, for unknown ids and for their own request', async () => {
      await approve(await pending('karim'), 'sophie').expect(403);
      await approve(crypto.randomUUID(), 'sophie').expect(403);
      await approve('not-a-uuid', 'sophie').expect(403);
      await approve(await pending('sophie'), 'sophie').expect(403);
    });

    it('closes a forgotten open session and logs it with the employee reason', async () => {
      const session = await prisma.workSession.create({
        data: { userId: ids.camille, clockIn: new Date(at('08:10')) },
      });
      const id = await pending('camille');

      const response = await approve(id, 'sophie').expect(200);

      expect(response.body).toMatchObject({
        status: 'APPROVED',
        decidedById: ids.sophie,
      });
      await expect(
        prisma.workSession.findUniqueOrThrow({ where: { id: session.id } }),
      ).resolves.toMatchObject({
        clockIn: new Date(at('08:00')),
        clockOut: new Date(at('17:00')),
      });
      await expect(prisma.auditLog.findMany()).resolves.toEqual([
        expect.objectContaining({
          actorId: ids.sophie,
          action: 'work_session.corrected',
          entityId: session.id,
          before: { clockIn: at('08:10'), clockOut: null },
          after: { clockIn: at('08:00'), clockOut: at('17:00') },
          reason: 'Demande de correction : Départ oublié',
        }),
      ]);
    });

    it('keeps the break of a day with two sessions', async () => {
      const morning = await prisma.workSession.create({
        data: {
          userId: ids.camille,
          clockIn: new Date(at('08:30')),
          clockOut: new Date(at('12:00')),
        },
      });
      const afternoon = await prisma.workSession.create({
        data: { userId: ids.camille, clockIn: new Date(at('13:00')) },
      });

      await approve(await pending('camille'), 'sophie').expect(200);

      const sessions = await prisma.workSession.findMany({
        orderBy: { clockIn: 'asc' },
      });
      expect(sessions.map((s) => [s.id, s.clockIn, s.clockOut])).toEqual([
        [morning.id, new Date(at('08:00')), new Date(at('12:00'))],
        [afternoon.id, new Date(at('13:00')), new Date(at('17:00'))],
      ]);
    });

    it('creates the session of a day without any', async () => {
      await approve(await pending('camille'), 'marc').expect(200);

      await expect(prisma.workSession.findMany()).resolves.toEqual([
        expect.objectContaining({
          userId: ids.camille,
          clockIn: new Date(at('08:00')),
          clockOut: new Date(at('17:00')),
          source: 'MANUAL',
        }),
      ]);
    });

    it('answers 409 for a request already decided', async () => {
      const id = await pending('camille');
      await approve(id, 'sophie').expect(200);

      await approve(id, 'sophie').expect(409);
    });

    it('answers 409 and changes nothing when the day overlaps another session', async () => {
      await prisma.workSession.create({
        data: {
          userId: ids.camille,
          clockIn: day.minus({ hours: 2 }).toJSDate(),
          clockOut: new Date(at('09:00')),
        },
      });
      const id = await pending('camille');

      await approve(id, 'sophie').expect(409);

      await expect(
        prisma.correctionRequest.findUniqueOrThrow({ where: { id } }),
      ).resolves.toMatchObject({ status: 'PENDING' });
      await expect(prisma.auditLog.count()).resolves.toBe(0);
    });

    it('answers 422 when the request does not fit the day sessions', async () => {
      await prisma.workSession.createMany({
        data: [
          {
            userId: ids.camille,
            clockIn: new Date(at('07:00')),
            clockOut: new Date(at('07:30')),
          },
          {
            userId: ids.camille,
            clockIn: new Date(at('13:00')),
            clockOut: new Date(at('16:00')),
          },
        ],
      });

      await approve(await pending('camille'), 'sophie').expect(422);
    });
  });

  describe('POST /api/correction-requests/{id}/reject', () => {
    const reject = (id: string, who?: string, comment = 'Badge vu à 9 h') =>
      as(http().post(`/api/correction-requests/${id}/reject`), who).send({
        comment,
      });

    it('answers 401 without authentication', async () => {
      await reject(crypto.randomUUID()).expect(401);
    });

    it('answers 403 to an employee and outside the manager teams', async () => {
      await reject(await pending('camille'), 'karim').expect(403);
      await reject(await pending('karim'), 'sophie').expect(403);
    });

    it('rejects with a comment and leaves the sessions alone', async () => {
      const id = await pending('camille');

      const response = await reject(id, 'sophie').expect(200);

      expect(response.body).toMatchObject({
        status: 'REJECTED',
        decisionComment: 'Badge vu à 9 h',
        decidedById: ids.sophie,
      });
      await expect(prisma.workSession.count()).resolves.toBe(0);
    });

    it('answers 422 without a comment', async () => {
      await reject(await pending('camille'), 'sophie', '').expect(422);
    });

    it('answers 409 for a request already decided', async () => {
      const id = await pending('camille');
      await reject(id, 'sophie').expect(200);

      await reject(id, 'sophie').expect(409);
    });
  });

  describe('POST /api/work-sessions', () => {
    const add = (who?: string, body: Record<string, unknown> = {}) =>
      as(http().post('/api/work-sessions'), who).send({
        userId: ids.camille,
        clockIn: at('08:00'),
        clockOut: at('12:00'),
        reason: 'Pointeuse en panne',
        ...body,
      });

    it('answers 401 without authentication', async () => {
      await add().expect(401);
    });

    it('answers 403 to an employee, outside the manager teams and for oneself', async () => {
      await add('karim').expect(403);
      await add('nadia').expect(403);
      await add('sophie', { userId: ids.sophie }).expect(403);
    });

    it('adds a manual session and logs it', async () => {
      const response = await add('sophie').expect(201);

      expect(response.body).toMatchObject({
        userId: ids.camille,
        clockIn: at('08:00'),
        clockOut: at('12:00'),
        source: 'MANUAL',
      });
      await expect(prisma.auditLog.findMany()).resolves.toEqual([
        expect.objectContaining({
          action: 'work_session.created',
          entityId: response.body.id,
          before: null,
          reason: 'Pointeuse en panne',
        }),
      ]);
    });

    it('answers 409 when it overlaps another session', async () => {
      await add('sophie').expect(201);

      await add('sophie', {
        clockIn: at('11:00'),
        clockOut: at('13:00'),
      }).expect(409);
    });

    it.each([
      ['a missing reason', { reason: '' }],
      ['a departure before the arrival', { clockOut: at('07:00') }],
      [
        'a session in the future',
        {
          clockIn: DateTime.now().plus({ hours: 1 }).toUTC().toISO(),
          clockOut: null,
        },
      ],
    ])('answers 422 for %s', async (_case, body) => {
      await add('sophie', body).expect(422);
    });
  });
});
