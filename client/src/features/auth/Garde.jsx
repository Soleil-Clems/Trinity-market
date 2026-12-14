import { useEffect } from 'react';
import { useRouter } from 'next/router';
import { useAuth } from './AuthProvider';
import { estPublique, peutAcceder } from './routes';
import Interdit from './Interdit';

export default function Garde({ children }) {
  const router = useRouter();
  const { statut, role } = useAuth();
  const publique = estPublique(router.pathname);
  const redirection = !publique && (statut === 'anonyme' || statut === 'deconnecte');
  const retour = statut === 'anonyme';

  useEffect(() => {
    if (!redirection) return;
    router.replace(retour ? { pathname: '/', query: { suivant: router.asPath } } : '/');
  }, [redirection, retour, router]);

  if (publique) return children;
  if (statut !== 'connecte') {
    return (
      <p className="app-loading" role="status">
        Chargement…
      </p>
    );
  }
  if (!peutAcceder(role, router.pathname)) return <Interdit />;
  return children;
}
