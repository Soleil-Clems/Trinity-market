import { describe, expect, it, vi } from 'vitest';
import { db } from '@/mocks/db';
import { ApiError, api, getAccessToken, getEtatSession, setSession, unwrap } from './client';

const EMPLOYEE = 'camille.m@trinitymarket.fr';
const MANAGER = 'sophie.l@trinitymarket.fr';

async function connecter(email: string) {
  const session = unwrap(await api.POST('/auth/login', { body: { email, password: 'demonstration' } }));
  setSession(session);
  return session;
}

describe('client API typé', () => {
  it('ouvre une session et garde le jeton en mémoire', async () => {
    const session = await connecter(EMPLOYEE);
    expect(session.user.role).toBe('EMPLOYEE');
    expect(getAccessToken()).toBe(session.accessToken);
    expect(getEtatSession().statut).toBe('connecte');
    expect(localStorage.getItem('tm-access-token')).toBeNull();
    const moi = unwrap(await api.GET('/me'));
    expect(moi.firstName).toBe('Camille');
  });

  it('refuse un email inconnu puis bloque après 5 échecs avec Retry-After', async () => {
    let derniere: ApiError | null = null;
    for (let i = 0; i < 5; i += 1) {
      try {
        unwrap(await api.POST('/auth/login', { body: { email: 'inconnu@trinitymarket.fr', password: 'x' } }));
      } catch (e) {
        derniere = e as ApiError;
      }
    }
    expect(derniere?.status).toBe(429);
    expect(derniere?.retryAfter).toBe(60);
  });

  it('renouvelle la session sur 401 puis rejoue la requête', async () => {
    await connecter(EMPLOYEE);
    setSession({
      accessToken: 'mock.AT-0211.1',
      tokenType: 'Bearer',
      expiresIn: 900,
      user: { id: 'AT-0211', role: 'EMPLOYEE' },
    });
    const moi = unwrap(await api.GET('/me'));
    expect(moi.id).toBe('AT-0211');
    expect(getAccessToken()).not.toBe('mock.AT-0211.1');
  });

  it('signale une session expirée quand le renouvellement échoue', async () => {
    const expire = vi.fn();
    window.addEventListener('tm-session-expired', expire);
    setSession({
      accessToken: 'mock.AT-0211.1',
      tokenType: 'Bearer',
      expiresIn: 900,
      user: { id: 'AT-0211', role: 'EMPLOYEE' },
    });
    db().refresh = null;
    const { response } = await api.GET('/me');
    expect(response.status).toBe(401);
    expect(expire).toHaveBeenCalledTimes(1);
    expect(getEtatSession().statut).toBe('anonyme');
    window.removeEventListener('tm-session-expired', expire);
  });

  it('signale un 403 pour l’afficher', async () => {
    const interdit = vi.fn();
    window.addEventListener('tm-forbidden', interdit);
    await connecter(EMPLOYEE);
    const { response } = await api.GET('/users');
    expect(response.status).toBe(403);
    expect(interdit).toHaveBeenCalledTimes(1);
    window.removeEventListener('tm-forbidden', interdit);
  });

  it('cloisonne les données d’un manager à ses équipes', async () => {
    await connecter(MANAGER);
    const { items } = unwrap(await api.GET('/users', { params: { query: { pageSize: 100 } } }));
    expect(items.map((u) => u.id).sort()).toEqual(['AT-0204', 'AT-0211', 'AT-0218', 'AT-0225']);
    const { response } = await api.GET('/users/{userId}', { params: { path: { userId: 'AT-0312' } } });
    expect(response.status).toBe(403);
  });

  it('bascule le pointage arrivée, sortie puis reprise', async () => {
    await connecter(EMPLOYEE);
    expect(unwrap(await api.POST('/me/clock')).status).toBe('IN');
    expect(unwrap(await api.POST('/me/clock')).status).toBe('OUT');
    const reprise = unwrap(await api.POST('/me/clock'));
    expect(reprise.status).toBe('IN');
    const courant = unwrap(await api.GET('/me/clock'));
    expect(courant.sessionId).toBe(reprise.sessionId);
  });

  it('applique une demande de correction et la trace dans le journal', async () => {
    await connecter(EMPLOYEE);
    const demande = unwrap(
      await api.POST('/correction-requests', {
        body: {
          date: '2026-10-12',
          clockIn: '2026-10-12T06:00:00.000Z',
          clockOut: '2026-10-12T14:00:00.000Z',
          reason: 'Badge oublié',
        },
      }),
    );
    await connecter(MANAGER);
    const appliquee = unwrap(
      await api.POST('/correction-requests/{requestId}/approve', {
        params: { path: { requestId: demande.id } },
        body: {},
      }),
    );
    expect(appliquee.status).toBe('APPROVED');
    const journal = unwrap(
      await api.GET('/audit-logs', { params: { query: { from: '2026-01-01', to: '2030-01-01' } } }),
    );
    expect(journal.some((l) => l.userId === 'AT-0211' && l.reason?.includes('Badge oublié'))).toBe(true);
  });
});
