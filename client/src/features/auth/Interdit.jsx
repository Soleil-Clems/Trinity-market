import Head from 'next/head';
import Link from 'next/link';
import { useAuth } from './AuthProvider';
import { accueil } from './routes';

export default function Interdit() {
  const { role } = useAuth();
  return (
    <main id="contenu" className="status-page" tabIndex={-1}>
      <Head>
        <title>Accès refusé · Time Manager</title>
      </Head>
      <div>
        <span className="status-code" aria-hidden="true">
          403
        </span>
        <h1>Accès refusé</h1>
        <p className="sub">
          Votre rôle ne donne pas accès à cette page. Si vous pensez qu’il s’agit d’une erreur, adressez-vous à votre
          manager ou au service RH.
        </p>
        <Link className="btn primary" href={role ? accueil(role) : '/'}>
          Revenir à mon espace
        </Link>
      </div>
    </main>
  );
}
