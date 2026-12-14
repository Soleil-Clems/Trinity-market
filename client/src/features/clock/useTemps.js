import { useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, api, listeOuVide, unwrap } from '@/shared/api/client';
import { cles } from '@/shared/api/query';
import { useHorloge } from '@/shared/useHorloge';
import { useToast } from '@/shared/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { useUtilisateursBruts } from '@/features/users/hooks';
import { planCorrection } from './correction';
import { grouperJournal } from './groupeJournal';
import {
  TYPE_DEPUIS_API,
  TYPE_VERS_API,
  addDays,
  dateLocale,
  heureLocale,
  horodatage,
  iso,
  jourCourt,
  lundi,
  sessionsVersJours,
} from './temps';

const CLE_PAUSES = 'tm-pauses';

function pausesNotees() {
  try {
    return new Set(JSON.parse(localStorage.getItem(CLE_PAUSES) || '[]'));
  } catch {
    return new Set();
  }
}

function noterPause(sessionId) {
  const pauses = [...pausesNotees(), sessionId].slice(-50);
  localStorage.setItem(CLE_PAUSES, JSON.stringify(pauses));
}

const debutDuJour = (date) => new Date(`${date}T00:00:00`).toISOString();

async function sessionsDe(userIds, from, to) {
  const listes = await Promise.all(
    userIds.map(
      async (userId) =>
        unwrap(
          await api.GET('/users/{userId}/sessions', {
            params: {
              path: { userId },
              query: { from: debutDuJour(from), to: debutDuJour(iso(addDays(new Date(`${to}T12:00:00`), 1))) },
            },
          }),
        ).sessions,
    ),
  );
  const pauses = pausesNotees();
  return listes
    .flat()
    .map((s) => ({ ...s, endReason: s.clockOut ? (pauses.has(s.id) ? 'BREAK' : 'END_OF_DAY') : null }));
}

const STATUTS = { PENDING: 'attente', APPROVED: 'acceptee', REJECTED: 'refusee' };

export function plageParDefaut(now) {
  const debut = lundi(now);
  return { from: iso(addDays(debut, -21)), to: iso(addDays(debut, 6)) };
}

export function demandeDepuisApi(r) {
  return {
    id: r.id,
    userId: r.userId,
    date: r.date,
    arrivee: heureLocale(r.clockIn),
    depart: heureLocale(r.clockOut),
    motif: r.reason,
    statut: STATUTS[r.status] || 'attente',
    decision: r.decisionComment || '',
    le: r.createdAt,
  };
}

const congeDepuisApi = (a) => ({
  id: a.id,
  userId: a.userId,
  type: TYPE_DEPUIS_API[a.type] || 'sans_solde',
  du: a.startDate,
  au: a.endDate,
});

export function useDemandes() {
  const { statut } = useAuth();
  return useQuery({
    queryKey: cles.demandes,
    queryFn: async () => listeOuVide(await api.GET('/correction-requests')),
    enabled: statut === 'connecte',
    select: (liste) => liste.map(demandeDepuisApi),
  });
}

export function useDemandesEnAttente() {
  const { data } = useDemandes();
  return (data || []).filter((d) => d.statut === 'attente').length;
}

export function useTemps({ absences: plageAbsences } = {}) {
  const now = useHorloge(30000);
  const { role, utilisateur } = useAuth();
  const client = useQueryClient();
  const toast = useToast();
  const encadrant = role === 'MANAGER' || role === 'ADMIN';
  const equipe = useUtilisateursBruts();
  const ids = encadrant ? (equipe.data || []).map((u) => u.id) : utilisateur ? [utilisateur.id] : [];
  const plage = now ? plageParDefaut(now) : { from: '', to: '' };
  const absences =
    plageAbsences || (now ? { from: plage.from, to: iso(addDays(lundi(now), 90)) } : { from: '', to: '' });

  const sessions = useQuery({
    queryKey: [...cles.sessions(plage.from, plage.to), ids.join(',')],
    queryFn: () => sessionsDe(ids, plage.from, plage.to),
    enabled: Boolean(now) && ids.length > 0,
    refetchInterval: 60000,
  });
  const conges = useQuery({
    queryKey: cles.absences(absences.from, absences.to),
    queryFn: async () =>
      listeOuVide(await api.GET('/absences', { params: { query: { from: absences.from, to: absences.to } } })),
    enabled: Boolean(absences.from),
    select: (liste) => liste.map(congeDepuisApi),
    placeholderData: (precedent) => precedent,
  });
  const demandes = useDemandes();
  const journal = useQuery({
    queryKey: cles.journal,
    queryFn: async () => {
      const aujourdhui = new Date();
      const from = iso(addDays(aujourdhui, -365));
      return listeOuVide(
        await api.GET('/audit-logs', { params: { query: { entityType: 'WorkSession', from, to: iso(aujourdhui) } } }),
      );
    },
    enabled: encadrant && Boolean(now),
  });

  const recs = useMemo(() => sessionsVersJours(sessions.data || []), [sessions.data]);
  const entrees = useMemo(() => grouperJournal(journal.data || []), [journal.data]);

  const rafraichir = (...listes) => Promise.all(listes.map((queryKey) => client.invalidateQueries({ queryKey })));

  async function executer(action, apres) {
    try {
      await action();
      return true;
    } catch (e) {
      if (!(e instanceof ApiError) || (e.status !== 401 && e.status !== 403)) {
        toast.erreur(
          !(e instanceof ApiError)
            ? 'Le serveur ne répond pas. Réessayez dans un instant.'
            : e.status === 404
              ? 'Cette fonction n’est pas encore disponible. Demandez à votre manager de faire la modification.'
              : e.fields[0]?.message || e.message,
        );
      }
      return false;
    } finally {
      await apres?.();
    }
  }

  function presence(userId, date) {
    const r = recs.find((x) => x.userId === userId && x.date === date);
    return r ? { arrivee: r.arrivee, depart: r.depart, pauseDepuis: r.pauseDepuis } : null;
  }

  function pointer(action) {
    return executer(
      async () => {
        const avant = unwrap(await api.GET('/me/clock'));
        const entrer = action === 'arrivee' || action === 'reprise';
        if (entrer && avant.forgotten) {
          throw new ApiError(
            409,
            `Votre pointage du ${jourCourt(dateLocale(avant.since))} est resté ouvert. Utilisez « Demander une correction » pour indiquer votre heure de départ ; vous pourrez pointer dès que votre manager l’aura acceptée.`,
          );
        }
        if (entrer === (avant.status === 'IN')) return;
        unwrap(await api.POST('/me/clock'));
        if (action === 'pause') noterPause(avant.sessionId);
      },
      () => rafraichir(['sessions']),
    );
  }

  function corriger(rec, valeurs, motif) {
    return executer(
      async () => {
        for (const op of planCorrection(rec, valeurs)) {
          if (op.type === 'create') {
            unwrap(
              await api.POST('/work-sessions', {
                body: { userId: rec.userId, clockIn: op.corps.clockIn, clockOut: op.corps.clockOut, reason: motif },
              }),
            );
          } else {
            unwrap(
              await api.PATCH('/sessions/{sessionId}', {
                params: { path: { sessionId: op.id } },
                body: { ...op.corps, reason: motif },
              }),
            );
          }
        }
      },
      () => rafraichir(['sessions'], cles.journal),
    );
  }

  function demander(d) {
    return executer(
      async () => {
        const reponse = await api.POST('/correction-requests', {
          body: {
            date: d.date,
            clockIn: horodatage(d.date, d.arrivee),
            clockOut: horodatage(d.date, d.depart),
            reason: d.motif,
          },
        });
        if (reponse.response.status === 409) {
          throw new ApiError(409, 'Vous avez déjà une demande en attente pour ce jour.');
        }
        unwrap(reponse);
      },
      () => rafraichir(cles.demandes),
    );
  }

  function decider(id, accepte, commentaire) {
    return executer(
      async () => {
        if (accepte)
          unwrap(
            await api.POST('/correction-requests/{requestId}/approve', {
              params: { path: { requestId: id } },
              body: { comment: commentaire || null },
            }),
          );
        else
          unwrap(
            await api.POST('/correction-requests/{requestId}/reject', {
              params: { path: { requestId: id } },
              body: { comment: commentaire },
            }),
          );
      },
      () => rafraichir(cles.demandes, ['sessions'], cles.journal),
    );
  }

  function ajouterConge(c) {
    return executer(
      async () => {
        unwrap(
          await api.POST('/absences', {
            body: { userId: c.userId, type: TYPE_VERS_API[c.type], startDate: c.du, endDate: c.au },
          }),
        );
      },
      () => rafraichir(['absences'], ['sessions']),
    );
  }

  function supprimerConge(id) {
    return executer(
      async () => {
        unwrap(await api.DELETE('/absences/{absenceId}', { params: { path: { absenceId: id } } }));
      },
      () => rafraichir(['absences'], ['sessions']),
    );
  }

  return {
    now,
    ready:
      Boolean(now) && sessions.isSuccess && conges.isSuccess && demandes.isSuccess && (!encadrant || journal.isSuccess),
    erreur: sessions.error || conges.error || demandes.error || journal.error || null,
    recs,
    conges: conges.data || [],
    store: { demandes: demandes.data || [], journal: entrees },
    presence,
    pointer,
    corriger,
    demander,
    decider,
    ajouterConge,
    supprimerConge,
  };
}
