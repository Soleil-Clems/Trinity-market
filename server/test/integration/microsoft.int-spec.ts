import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../src/app.module.js';
import { MICROSOFT_OIDC_CLIENT } from '../../src/auth/microsoft/microsoft-auth.controller.js';
import type { MicrosoftIdentity } from '../../src/auth/microsoft/microsoft-oidc.client.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';

const EMAIL = 'camille.laurent@trinitymarket.example';
const PENDING = {
  state: 'expected-state',
  nonce: 'nonce',
  codeVerifier: 'verifier',
};
const AUTHORIZE_URL =
  'https://login.microsoftonline.com/tenant/oauth2/v2.0/authorize?state=expected-state';
const FRONT = 'http://localhost:8080';

function cookies(response: request.Response): string[] {
  return (
    (response.headers['set-cookie'] as unknown as string[] | undefined) ?? []
  );
}

function cookieValue(response: request.Response, name: string): string {
  return cookies(response)
    .find((cookie) => cookie.startsWith(`${name}=`))!
    .split(';')[0];
}

async function createApp(client: unknown): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(MICROSOFT_OIDC_CLIENT)
    .useValue(client)
    .compile();
  const app = moduleRef.createNestApplication();
  app.setGlobalPrefix('api');
  await app.init();
  return app;
}

describe('Microsoft sign-in (integration)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let userId: string;
  const client = {
    identity: { oid: 'microsoft-oid', email: EMAIL } as MicrosoftIdentity,
    failure: undefined as Error | undefined,
    startAuthorization: vi.fn(() =>
      Promise.resolve({ url: new URL(AUTHORIZE_URL), pending: PENDING }),
    ),
    completeAuthorization: vi.fn(() =>
      client.failure
        ? Promise.reject(client.failure)
        : Promise.resolve(client.identity),
    ),
  };

  beforeAll(async () => {
    app = await createApp(client);
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    client.identity = { oid: 'microsoft-oid', email: EMAIL };
    client.failure = undefined;
    client.completeAuthorization.mockClear();
    await prisma.$executeRawUnsafe(
      'TRUNCATE TABLE "users", "auth_attempts" CASCADE',
    );
    userId = (
      await prisma.user.create({
        data: {
          firstName: 'Camille',
          lastName: 'Laurent',
          email: EMAIL,
          contractMinutesPerWeek: 2100,
        },
      })
    ).id;
  });

  const start = () => request(app.getHttpServer()).get('/api/auth/microsoft');

  const callback = async (query: string, withCookie = true) => {
    const pendingCookie = cookieValue(await start(), 'microsoft_auth');
    const call = request(app.getHttpServer()).get(
      `/api/auth/microsoft/callback?${query}`,
    );

    return withCookie ? call.set('Cookie', pendingCookie) : call;
  };

  const expectFailure = (response: request.Response, error: string) => {
    expect(response.status).toBe(302);
    expect(response.headers.location).toBe(`${FRONT}/login?error=${error}`);
    expect(cookies(response).some((c) => c.startsWith('refresh_token='))).toBe(
      false,
    );
  };

  describe('GET /api/auth/microsoft', () => {
    it('redirects to Microsoft and keeps the pending checks in a hardened cookie', async () => {
      const response = await start().expect(302);
      const pending = cookies(response).find((c) =>
        c.startsWith('microsoft_auth='),
      )!;

      expect(response.headers.location).toBe(AUTHORIZE_URL);
      expect(pending).toContain('HttpOnly');
      expect(pending).toContain('SameSite=Lax');
      expect(pending).toContain('Path=/api/auth/microsoft');
      expect(pending).not.toContain('expected-state');
    });
  });

  describe('GET /api/auth/microsoft/callback', () => {
    it('signs in a pre-registered employee and links the Microsoft account', async () => {
      const response = await callback('code=abc&state=expected-state');

      expect(response.status).toBe(302);

      expect(response.headers.location).toBe(`${FRONT}/`);
      const user = await prisma.user.findUniqueOrThrow({
        where: { id: userId },
      });
      expect(user.microsoftId).toBe('microsoft-oid');

      const refreshed = await request(app.getHttpServer())
        .post('/api/auth/refresh')
        .set('Cookie', cookieValue(response, 'refresh_token'))
        .expect(200);
      expect(refreshed.body.user).toMatchObject({ id: userId, email: EMAIL });
    });

    it('recognizes a linked account by its oid even if the email changed', async () => {
      await prisma.user.update({
        where: { id: userId },
        data: { microsoftId: 'microsoft-oid' },
      });
      client.identity = { oid: 'microsoft-oid', email: 'renamed@epitech.eu' };

      const response = await callback('code=abc&state=expected-state');

      expect(response.headers.location).toBe(`${FRONT}/`);
    });

    it('refuses an unknown Microsoft account without creating anything', async () => {
      client.identity = { oid: 'other-oid', email: 'stranger@epitech.eu' };

      const response = await callback('code=abc&state=expected-state');

      expectFailure(response, 'microsoft_account_unknown');
      expect(await prisma.user.count()).toBe(1);
    });

    it('refuses an account already linked to another Microsoft identity', async () => {
      await prisma.user.update({
        where: { id: userId },
        data: { microsoftId: 'first-oid' },
      });
      client.identity = { oid: 'second-oid', email: EMAIL };

      expectFailure(
        await callback('code=abc&state=expected-state'),
        'microsoft_account_unknown',
      );
    });

    it('refuses a deleted account', async () => {
      await prisma.user.update({
        where: { id: userId },
        data: { microsoftId: 'microsoft-oid', deletedAt: new Date() },
      });

      expectFailure(
        await callback('code=abc&state=expected-state'),
        'microsoft_account_unknown',
      );
    });

    it('refuses an invalid state before talking to Microsoft', async () => {
      expectFailure(
        await callback('code=abc&state=forged-state'),
        'microsoft_invalid_state',
      );
      expect(client.completeAuthorization).not.toHaveBeenCalled();
    });

    it('refuses a callback without the pending cookie', async () => {
      expectFailure(
        await callback('code=abc&state=expected-state', false),
        'microsoft_invalid_state',
      );
    });

    it('reports a cancelled sign-in', async () => {
      expectFailure(
        await callback('error=access_denied&state=expected-state'),
        'microsoft_cancelled',
      );
    });

    it('reports a rejected ID token', async () => {
      client.failure = new Error('unexpected JWT "aud" (audience) claim value');

      expectFailure(
        await callback('code=abc&state=expected-state'),
        'microsoft_failed',
      );
    });

    it('clears the pending cookie', async () => {
      const response = await callback('code=abc&state=expected-state');

      expect(cookieValue(response, 'microsoft_auth')).toBe('microsoft_auth=');
    });
  });

  describe('without Microsoft configuration', () => {
    it('redirects to the login page with a clear error', async () => {
      const unconfigured = await createApp(null);

      try {
        const response = await request(unconfigured.getHttpServer())
          .get('/api/auth/microsoft')
          .expect(302);

        expect(response.headers.location).toBe(
          `${FRONT}/login?error=microsoft_unavailable`,
        );
      } finally {
        await unconfigured.close();
      }
    });
  });
});
