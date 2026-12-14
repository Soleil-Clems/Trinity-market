import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, api, unwrap } from '@/shared/api/client';
import { cles } from '@/shared/api/query';
import { useAuth } from '@/features/auth/AuthProvider';
import { useTeams } from '@/features/teams/hooks';
import { equipeDepuisMe, motifVersApi, userDepuisApi, userVersApi } from './modele';

const TAILLE_PAGE = 100;
const CHAMPS_MODIFIABLES = ['firstName', 'lastName', 'email', 'phone', 'contractMinutesPerWeek'];

export async function listerUtilisateurs() {
  const tous = [];
  for (let page = 1; ; page += 1) {
    const reponse = unwrap(await api.GET('/users', { params: { query: { page, pageSize: TAILLE_PAGE } } }));
    tous.push(...reponse.items);
    if (tous.length >= reponse.total || reponse.items.length === 0) return tous;
  }
}

export function useUtilisateursBruts() {
  const { role } = useAuth();
  return useQuery({
    queryKey: cles.utilisateurs,
    queryFn: listerUtilisateurs,
    enabled: role === 'MANAGER' || role === 'ADMIN',
  });
}

function differences(avant, apres) {
  return Object.fromEntries(CHAMPS_MODIFIABLES.filter((k) => apres[k] !== avant[k]).map((k) => [k, apres[k]]));
}

export function useMeQuery() {
  const { statut } = useAuth();
  return useQuery({
    queryKey: cles.moi,
    queryFn: async () => unwrap(await api.GET('/me')),
    enabled: statut === 'connecte',
  });
}

export function useMoi() {
  const { data, isSuccess } = useMeQuery();
  if (!isSuccess) return { moi: null, equipesMoi: [], ready: false };
  const equipesMoi = (data.teams || []).map(equipeDepuisMe);
  return { moi: userDepuisApi(data, equipesMoi), equipesMoi, ready: true };
}

export function useUsers() {
  const { role } = useAuth();
  const encadrant = role === 'MANAGER' || role === 'ADMIN';
  const { teams, ready: equipesPretes } = useTeams();
  const { data: me } = useMeQuery();
  const requete = useUtilisateursBruts();
  if (!encadrant) {
    return { users: me ? [userDepuisApi(me, teams)] : [], ready: Boolean(me) && equipesPretes };
  }
  return { users: (requete.data || []).map((u) => userDepuisApi(u, teams)), ready: requete.isSuccess && equipesPretes };
}

export function useEnregistrerUser() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, avant, apres, changerRole }) => {
      const corps = userVersApi(apres);
      if (!changerRole) delete corps.role;
      let enregistre;
      if (!id) {
        if (!corps.phone) delete corps.phone;
        const reponse = await api.POST('/users', { body: { ...corps, role: corps.role || 'EMPLOYEE' } });
        if (reponse.response.status === 409) throw new ApiError(409, 'Cet email est déjà utilisé.');
        enregistre = unwrap(reponse);
      } else {
        const modifs = differences(userVersApi(avant), corps);
        if (Object.keys(modifs).length) {
          const reponse = await api.PATCH('/users/{userId}', { params: { path: { userId: id } }, body: modifs });
          if (reponse.response.status === 409) throw new ApiError(409, 'Cet email est déjà utilisé.');
          enregistre = unwrap(reponse);
        }
        const motif = motifVersApi(apres);
        if (JSON.stringify(motif) !== JSON.stringify(motifVersApi(avant))) {
          unwrap(await api.PUT('/users/{userId}/shifts', { params: { path: { userId: id } }, body: motif }));
        }
      }
      return enregistre;
    },
    onSettled: () => {
      client.invalidateQueries({ queryKey: cles.utilisateurs });
      client.invalidateQueries({ queryKey: cles.equipes });
      client.invalidateQueries({ queryKey: cles.moi });
    },
  });
}

export function useModifierTelephone() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (telephone) => unwrap(await api.PATCH('/me', { body: { phone: telephone || null } })),
    onSuccess: () => client.invalidateQueries({ queryKey: cles.moi }),
  });
}
