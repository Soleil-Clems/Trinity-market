import { QueryClient } from '@tanstack/react-query';
import { ApiError } from './client';

export function creerQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        retry: (tentatives, erreur) => erreur instanceof ApiError && erreur.status >= 500 && tentatives < 2,
      },
      mutations: { retry: false },
    },
  });
}

export const cles = {
  moi: ['moi'] as const,
  utilisateurs: ['utilisateurs'] as const,
  equipes: ['equipes'] as const,
  sessions: (from: string, to: string) => ['sessions', from, to] as const,
  absences: (from: string, to: string) => ['absences', from, to] as const,
  demandes: ['demandes'] as const,
  journal: ['journal'] as const,
  messages: ['messages'] as const,
};
