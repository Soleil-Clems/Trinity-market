import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, listeOuVide, unwrap } from '@/shared/api/client';
import { cles } from '@/shared/api/query';
import { useAuth } from '@/features/auth/AuthProvider';
import { heureLocale } from '@/features/clock/temps';

function messageDepuisApi(m) {
  const date = new Date(m.createdAt);
  const debutJour = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return {
    id: m.id,
    de: m.sender?.name || 'Time Manager',
    role: m.sender?.label || '',
    systeme: Boolean(m.system),
    sujet: m.subject,
    corps: m.body.split(/\n{2,}/),
    date,
    heure: heureLocale(m.createdAt),
    jours: Math.round((debutJour(new Date()) - debutJour(date)) / 86400000),
    lu: m.read,
  };
}

export function useMessages() {
  const { statut } = useAuth();
  const client = useQueryClient();
  const requete = useQuery({
    queryKey: cles.messages,
    queryFn: async () => listeOuVide(await api.GET('/me/messages')),
    enabled: statut === 'connecte',
    refetchInterval: 120000,
  });

  const modifier = useMutation({
    mutationFn: async ({ type, id, lu }) => {
      if (type === 'lu')
        return unwrap(
          await api.PATCH('/me/messages/{messageId}', { params: { path: { messageId: id } }, body: { read: lu } }),
        );
      if (type === 'tout') return unwrap(await api.POST('/me/messages/read-all'));
      return unwrap(await api.DELETE('/me/messages/{messageId}', { params: { path: { messageId: id } } }));
    },
    onMutate: async ({ type, id, lu }) => {
      await client.cancelQueries({ queryKey: cles.messages });
      const avant = client.getQueryData(cles.messages);
      client.setQueryData(cles.messages, (liste = []) => {
        if (type === 'lu') return liste.map((m) => (m.id === id ? { ...m, read: lu } : m));
        if (type === 'tout') return liste.map((m) => ({ ...m, read: true }));
        return liste.filter((m) => m.id !== id);
      });
      return { avant };
    },
    onError: (_e, _v, contexte) => client.setQueryData(cles.messages, contexte?.avant),
    onSettled: () => client.invalidateQueries({ queryKey: cles.messages }),
  });

  const messages = (requete.data || []).map(messageDepuisApi);
  return {
    messages,
    ready: requete.isSuccess,
    nonLus: messages.filter((m) => !m.lu).length,
    marquerLu: (id) => {
      const m = messages.find((x) => x.id === id);
      if (m && !m.lu) modifier.mutate({ type: 'lu', id, lu: true });
    },
    marquerNonLu: (id) => modifier.mutate({ type: 'lu', id, lu: false }),
    toutLire: () => modifier.mutate({ type: 'tout' }),
    archiver: (id) => modifier.mutate({ type: 'archive', id }),
  };
}
