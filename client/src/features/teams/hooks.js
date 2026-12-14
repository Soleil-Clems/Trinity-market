import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, unwrap } from '@/shared/api/client';
import { cles } from '@/shared/api/query';
import { useAuth } from '@/features/auth/AuthProvider';
import { useMoi, useUtilisateursBruts } from '@/features/users/hooks';
import { equipeDepuisApi } from '@/features/users/modele';

export function equipesDepuisUtilisateurs(utilisateurs) {
  const equipes = new Map();
  utilisateurs.forEach((u) =>
    (u.teams || []).forEach((t) => {
      if (!equipes.has(t.id)) equipes.set(t.id, { id: t.id, name: t.name, description: 'Équipes', memberIds: [] });
      equipes.get(t.id).memberIds.push(u.id);
    }),
  );
  return [...equipes.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function useTeams() {
  const { role } = useAuth();
  const encadrant = role === 'MANAGER' || role === 'ADMIN';
  const { equipesMoi, ready: moiPret } = useMoi();
  const requete = useUtilisateursBruts();
  if (!encadrant) return { teams: equipesMoi, ready: moiPret };
  return { teams: equipesDepuisUtilisateurs(requete.data || []).map(equipeDepuisApi), ready: requete.isSuccess };
}

export function useCreerEquipe() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (e) =>
      unwrap(
        await api.POST('/teams', {
          body: { name: e.nom.trim(), description: e.departement, managerId: e.manager, trackPunctuality: e.creneaux },
        }),
      ),
    onSettled: () => {
      client.invalidateQueries({ queryKey: cles.equipes });
      client.invalidateQueries({ queryKey: cles.utilisateurs });
    },
  });
}
