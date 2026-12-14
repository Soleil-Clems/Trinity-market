const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "/api";

export type Role = "EMPLOYEE" | "MANAGER" | "ADMIN";

export interface SessionUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: Role;
}

export interface Session {
  accessToken: string;
  tokenType: "Bearer";
  expiresIn: number;
  user: SessionUser;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    credentials: "include",
    headers: { "content-type": "application/json", ...init.headers },
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as {
      message?: string;
    };
    throw new ApiError(response.status, body.message ?? response.statusText);
  }

  return response.status === 204 ? (undefined as T) : (response.json() as T);
}

let pendingRefresh: Promise<Session> | null = null;

export function refreshSession(): Promise<Session> {
  pendingRefresh ??= call<Session>("/auth/refresh", { method: "POST" }).finally(
    () => {
      pendingRefresh = null;
    },
  );

  return pendingRefresh;
}

export function login(email: string, password: string): Promise<Session> {
  return call<Session>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export function logout(): Promise<void> {
  return call<void>("/auth/logout", { method: "POST" });
}

export const MICROSOFT_SIGN_IN_URL = `${API_URL}/auth/microsoft`;

export const SIGN_IN_ERRORS: Record<string, string> = {
  microsoft_account_unknown:
    "Aucun compte Time Manager n'est associé à ce compte Microsoft. Demandez à votre manager de vous inscrire.",
  microsoft_invalid_state:
    "La connexion a expiré ou a été interrompue. Réessayez.",
  microsoft_cancelled: "Connexion Microsoft annulée.",
  microsoft_failed:
    "La connexion Microsoft a échoué. Réessayez, ou contactez le support si le problème persiste.",
  microsoft_unavailable:
    "La connexion Microsoft n'est pas disponible pour le moment.",
};
