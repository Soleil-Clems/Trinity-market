import { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, getEtatSession, onSessionChange, refreshSession, setSession, unwrap } from '@/shared/api/client';

const Contexte = createContext(null);
const ETAT_SERVEUR = { statut: 'inconnu', session: null };

export function AuthProvider({ children }) {
  const client = useQueryClient();
  const etat = useSyncExternalStore(onSessionChange, getEtatSession, () => ETAT_SERVEUR);

  useEffect(() => {
    if (getEtatSession().statut === 'inconnu') refreshSession();
  }, []);

  const connecter = useCallback(async (email, password) => {
    const session = unwrap(await api.POST('/auth/login', { body: { email, password } }));
    setSession(session);
    return session;
  }, []);

  const connecterMicrosoft = useCallback(async (code, state) => {
    if (!code) {
      const session = await refreshSession();
      if (!session) throw new Error('La connexion Microsoft n’a pas abouti.');
      return session;
    }
    const session = unwrap(
      await api.GET('/auth/microsoft/callback', { params: { query: { code, state: state || '' } } }),
    );
    setSession(session);
    return session;
  }, []);

  const deconnecter = useCallback(async () => {
    try {
      await api.POST('/auth/logout');
    } catch {}
    setSession(null, 'deconnecte');
    client.clear();
  }, [client]);

  const valeur = useMemo(
    () => ({
      statut: etat.statut,
      utilisateur: etat.session?.user ?? null,
      role: etat.session?.user?.role ?? null,
      connecter,
      connecterMicrosoft,
      deconnecter,
    }),
    [etat, connecter, connecterMicrosoft, deconnecter],
  );

  return <Contexte.Provider value={valeur}>{children}</Contexte.Provider>;
}

export function useAuth() {
  const valeur = useContext(Contexte);
  if (!valeur) throw new Error('useAuth doit être utilisé sous AuthProvider');
  return valeur;
}
