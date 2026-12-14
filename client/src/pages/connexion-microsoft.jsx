import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import AuthLayout from '@/features/auth/AuthLayout';
import { useAuth } from '@/features/auth/AuthProvider';
import { messageErreur } from '@/features/auth/erreurs';
import { destinationApresConnexion } from '@/features/auth/routes';

export default function ConnexionMicrosoft() {
  const router = useRouter();
  const { connecterMicrosoft } = useAuth();
  const [erreur, setErreur] = useState('');
  const lance = useRef(false);

  useEffect(() => {
    if (!router.isReady || lance.current) return;
    lance.current = true;
    const { code, state, suivant } = router.query;
    connecterMicrosoft(typeof code === 'string' ? code : '', typeof state === 'string' ? state : '')
      .then((session) =>
        router.replace(destinationApresConnexion(session.user.role, typeof suivant === 'string' ? suivant : null)),
      )
      .catch((e) => setErreur(messageErreur(e, 'microsoft')));
  }, [router, connecterMicrosoft]);

  return (
    <AuthLayout titre="Connexion Microsoft">
      <div className="login-form">
        <h1>Connexion avec Microsoft</h1>
        {erreur ? (
          <>
            <p className="auth-msg erreur" role="alert">
              {erreur}
            </p>
            <Link className="btn primary block" href="/">
              Revenir à la connexion
            </Link>
          </>
        ) : (
          <p className="sub" role="status">
            Vérification de votre compte Microsoft…
          </p>
        )}
      </div>
    </AuthLayout>
  );
}
