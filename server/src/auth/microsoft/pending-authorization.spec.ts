import {
  PENDING_AUTHORIZATION_TTL_MS,
  PendingAuthorizationSealer,
} from './pending-authorization.js';

const SECRET = 'unit-test-secret-of-at-least-32-chars';
const PENDING = { state: 'state', nonce: 'nonce', codeVerifier: 'verifier' };
const NOW = Date.parse('2026-10-15T08:00:00.000Z');

describe('PendingAuthorizationSealer', () => {
  const sealer = new PendingAuthorizationSealer(SECRET);

  it('opens what it sealed', () => {
    expect(sealer.open(sealer.seal(PENDING, NOW), NOW)).toEqual({
      ...PENDING,
      expiresAt: NOW + PENDING_AUTHORIZATION_TTL_MS,
    });
  });

  it('refuses a value sealed with another secret', () => {
    const forged = new PendingAuthorizationSealer(
      'another-secret-of-at-least-32-characters',
    ).seal(PENDING, NOW);

    expect(sealer.open(forged, NOW)).toBeNull();
  });

  it('refuses a tampered payload', () => {
    const [, signature] = sealer.seal(PENDING, NOW).split('.');
    const payload = Buffer.from(
      JSON.stringify({ ...PENDING, state: 'attacker', expiresAt: NOW + 1000 }),
    ).toString('base64url');

    expect(sealer.open(`${payload}.${signature}`, NOW)).toBeNull();
  });

  it('refuses an expired value', () => {
    const sealed = sealer.seal(PENDING, NOW);

    expect(
      sealer.open(sealed, NOW + PENDING_AUTHORIZATION_TTL_MS + 1),
    ).toBeNull();
  });

  it.each([undefined, '', 'garbage', 'a.b.c'])(
    'refuses a malformed value: %s',
    (value) => {
      expect(sealer.open(value, NOW)).toBeNull();
    },
  );
});
