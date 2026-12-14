import createClient from 'openapi-fetch';
import type { components, paths } from './schema';

export type Schemas = components['schemas'];
export type Session = Schemas['Session'];

export const API_BASE = process.env.NEXT_PUBLIC_API_URL || '/api';

const SANS_RENOUVELLEMENT = [
  '/auth/login',
  '/auth/refresh',
  '/auth/logout',
  '/auth/forgot-password',
  '/auth/reset-password',
  '/auth/microsoft',
];

export type EtatSession = { statut: 'inconnu' | 'connecte' | 'anonyme' | 'deconnecte'; session: Session | null };

let accessToken: string | null = null;
let etat: EtatSession = { statut: 'inconnu', session: null };
let renouvellement: Promise<Session | null> | null = null;
const abonnes = new Set<(session: Session | null) => void>();

export class ApiError extends Error {
  status: number;
  retryAfter: number | null;
  fields: { field: string; message: string }[];

  constructor(
    status: number,
    message: string,
    retryAfter: number | null = null,
    fields: { field: string; message: string }[] = [],
  ) {
    super(message);
    this.status = status;
    this.retryAfter = retryAfter;
    this.fields = fields;
  }
}

function base(): string {
  if (typeof window === 'undefined') return API_BASE;
  return new URL(API_BASE, window.location.origin).href.replace(/\/$/, '');
}

function chemin(url: string): string {
  const pathname = new URL(url, typeof window === 'undefined' ? 'http://localhost' : window.location.origin).pathname;
  return pathname.replace(new URL(base(), 'http://localhost').pathname.replace(/\/$/, ''), '');
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function getEtatSession(): EtatSession {
  return etat;
}

export function setSession(session: Session | null, sansSession: 'anonyme' | 'deconnecte' = 'anonyme'): void {
  accessToken = session?.accessToken ?? null;
  etat = { statut: session ? 'connecte' : sansSession, session };
  abonnes.forEach((abonne) => abonne(session));
}

export function onSessionChange(abonne: (session: Session | null) => void): () => void {
  abonnes.add(abonne);
  return () => {
    abonnes.delete(abonne);
  };
}

export function refreshSession(): Promise<Session | null> {
  if (!renouvellement) {
    renouvellement = fetch(`${base()}/auth/refresh`, { method: 'POST', credentials: 'include' })
      .then(async (reponse) => (reponse.ok ? ((await reponse.json()) as Session) : null))
      .catch(() => null)
      .then((session) => {
        setSession(session);
        return session;
      })
      .finally(() => {
        renouvellement = null;
      });
  }
  return renouvellement;
}

function avecJeton(requete: Request): Request {
  if (accessToken) requete.headers.set('Authorization', `Bearer ${accessToken}`);
  return requete;
}

async function fetchAuthentifie(requete: Request): Promise<Response> {
  const copie = requete.clone();
  const reponse = await fetch(avecJeton(requete));
  const route = chemin(requete.url);

  if (reponse.status === 401 && !SANS_RENOUVELLEMENT.some((prefixe) => route.startsWith(prefixe))) {
    const session = await refreshSession();
    if (session) return fetch(avecJeton(copie));
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('tm-session-expired'));
  }
  if (reponse.status === 403 && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('tm-forbidden', { detail: route }));
  }
  return reponse;
}

export const api = createClient<paths>({
  baseUrl: base(),
  fetch: fetchAuthentifie,
  credentials: 'include',
});

type Resultat<T> = { data?: T; error?: unknown; response: Response };

export function unwrap<T>({ data, error, response }: Resultat<T>): T {
  if (error !== undefined || !response.ok) {
    const corps = (error ?? {}) as {
      message?: string;
      errors?: { field: string; message: string }[];
      details?: { path: string; message: string }[];
    };
    const champs = corps.details?.map(({ path, message }) => ({ field: path, message })) ?? corps.errors ?? [];
    const retry = response.headers.get('Retry-After');
    throw new ApiError(
      response.status,
      corps.message || `Erreur ${response.status}`,
      retry ? Number(retry) : null,
      champs,
    );
  }
  return data as T;
}

export function listeOuVide<T>(resultat: Resultat<T[]>): T[] {
  if (resultat.response.status === 404) return [];
  return unwrap(resultat);
}
