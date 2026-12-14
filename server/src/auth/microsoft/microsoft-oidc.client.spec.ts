import { createHash } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  exportJWK,
  generateKeyPair,
  type JWTPayload,
  type KeyObject,
  SignJWT,
} from 'jose';
import {
  MicrosoftIdentityError,
  MicrosoftOidcClient,
} from './microsoft-oidc.client.js';

const CLIENT_ID = 'time-manager-client-id';
const REDIRECT_URI = 'http://localhost:8080/api/auth/microsoft/callback';

interface FakeProvider {
  issuer: string;
  idToken: (nonce: string) => Promise<string>;
  challenge?: string;
  verifierMatched?: boolean;
}

describe('MicrosoftOidcClient', () => {
  let server: Server;
  let provider: FakeProvider;
  let signingKey: KeyObject;
  let foreignKey: KeyObject;

  const sign = (claims: JWTPayload, key = signingKey) =>
    new SignJWT(claims)
      .setProtectedHeader({ alg: 'RS256', kid: 'test-key' })
      .sign(key);

  const validClaims = (nonce: string): JWTPayload => ({
    iss: provider.issuer,
    aud: CLIENT_ID,
    sub: 'subject',
    oid: 'microsoft-oid',
    email: 'Camille.Laurent@TrinityMarket.example',
    nonce,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 300,
  });

  beforeAll(async () => {
    const keys = await generateKeyPair('RS256', { extractable: true });
    signingKey = keys.privateKey as KeyObject;
    foreignKey = (await generateKeyPair('RS256')).privateKey as KeyObject;
    const jwk = {
      ...(await exportJWK(keys.publicKey)),
      kid: 'test-key',
      alg: 'RS256',
      use: 'sig',
    };

    server = createServer((req, res) => {
      const url = new URL(req.url ?? '/', provider.issuer);
      const json = (body: unknown) => {
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify(body));
      };

      if (url.pathname === '/.well-known/openid-configuration') {
        return json({
          issuer: provider.issuer,
          authorization_endpoint: `${provider.issuer}/authorize`,
          token_endpoint: `${provider.issuer}/token`,
          jwks_uri: `${provider.issuer}/jwks`,
          response_types_supported: ['code'],
          id_token_signing_alg_values_supported: ['RS256'],
        });
      }

      if (url.pathname === '/jwks') {
        return json({ keys: [jwk] });
      }

      let body = '';
      req.on('data', (chunk: Buffer) => (body += chunk.toString()));
      req.on('end', () => {
        const form = new URLSearchParams(body);
        const verifier = form.get('code_verifier') ?? '';
        provider.verifierMatched =
          createHash('sha256').update(verifier).digest('base64url') ===
          provider.challenge;

        void provider.idToken(lastNonce).then((idToken) =>
          json({
            access_token: 'access',
            token_type: 'Bearer',
            id_token: idToken,
          }),
        );
      });
    });

    await new Promise<void>((resolve) =>
      server.listen(0, '127.0.0.1', resolve),
    );
  });

  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  let lastNonce = '';

  beforeEach(() => {
    const { port } = server.address() as AddressInfo;
    provider = {
      issuer: `http://127.0.0.1:${port}`,
      idToken: (nonce) => sign(validClaims(nonce)),
    };
  });

  const createClient = () =>
    new MicrosoftOidcClient({
      issuer: new URL(provider.issuer),
      clientId: CLIENT_ID,
      clientSecret: 'secret',
      redirectUri: REDIRECT_URI,
      allowHttp: true,
    });

  const signIn = async (client = createClient(), tamperState = false) => {
    const { url, pending } = await client.startAuthorization();
    provider.challenge = url.searchParams.get('code_challenge') ?? undefined;
    lastNonce = pending.nonce;
    const query = new URLSearchParams({
      code: 'authorization-code',
      state: tamperState ? 'forged-state' : pending.state,
    });

    return client.completeAuthorization(query, {
      ...pending,
      expiresAt: Date.now() + 60_000,
    });
  };

  it('builds an authorization URL with PKCE S256, state and nonce', async () => {
    const { url, pending } = await createClient().startAuthorization();

    expect(url.origin + url.pathname).toBe(`${provider.issuer}/authorize`);
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      client_id: CLIENT_ID,
      redirect_uri: REDIRECT_URI,
      response_type: 'code',
      scope: 'openid profile email',
      state: pending.state,
      nonce: pending.nonce,
      code_challenge_method: 'S256',
    });
    expect(url.searchParams.get('code_challenge')).toBe(
      createHash('sha256').update(pending.codeVerifier).digest('base64url'),
    );
  });

  it('returns the oid and the lower-cased email of a valid ID token', async () => {
    await expect(signIn()).resolves.toEqual({
      oid: 'microsoft-oid',
      email: 'camille.laurent@trinitymarket.example',
    });
    expect(provider.verifierMatched).toBe(true);
  });

  it('falls back on preferred_username when there is no email claim', async () => {
    provider.idToken = (nonce) =>
      sign({
        ...validClaims(nonce),
        email: undefined,
        preferred_username: 'k@trinitymarket.example',
      });

    await expect(signIn()).resolves.toMatchObject({
      email: 'k@trinitymarket.example',
    });
  });

  it.each([
    [
      'signed with an unknown key',
      (nonce: string) => sign(validClaims(nonce), foreignKey),
    ],
    [
      'issued for another application',
      (nonce: string) => sign({ ...validClaims(nonce), aud: 'another-app' }),
    ],
    [
      'issued by another tenant',
      (nonce: string) =>
        sign({
          ...validClaims(nonce),
          iss: 'https://login.microsoftonline.com/other/v2.0',
        }),
    ],
    [
      'with another nonce',
      (nonce: string) => sign({ ...validClaims(nonce), nonce: 'replayed' }),
    ],
    [
      'expired',
      (nonce: string) =>
        sign({ ...validClaims(nonce), iat: 1_000, exp: 2_000 }),
    ],
  ])('rejects an ID token %s', async (_case, idToken) => {
    provider.idToken = idToken;

    await expect(signIn()).rejects.toThrow();
  });

  it('rejects a callback whose state does not match', async () => {
    await expect(signIn(createClient(), true)).rejects.toThrow();
  });

  it('rejects an ID token without oid', async () => {
    provider.idToken = (nonce) =>
      sign({ ...validClaims(nonce), oid: undefined });

    await expect(signIn()).rejects.toBeInstanceOf(MicrosoftIdentityError);
  });
});
