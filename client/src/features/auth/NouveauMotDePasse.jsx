import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { api, unwrap } from '@/shared/api/client';
import { TextField } from '@/shared/ui';
import AuthLayout from './AuthLayout';
import { messageErreur } from './erreurs';

const LONGUEUR = 12;

export default function NouveauMotDePasse({ titre, intro, bouton, succes }) {
  const router = useRouter();
  const jeton = typeof router.query.token === 'string' ? router.query.token : '';
  const [motDePasse, setMotDePasse] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [erreurs, setErreurs] = useState({});
  const [erreur, setErreur] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const [fini, setFini] = useState(false);

  async function soumettre(e) {
    e.preventDefault();
    const suivantes = {};
    if (motDePasse.length < LONGUEUR) suivantes.motDePasse = `${LONGUEUR} caractères minimum.`;
    if (confirmation !== motDePasse) suivantes.confirmation = 'Les deux mots de passe ne correspondent pas.';
    setErreurs(suivantes);
    setErreur(Object.keys(suivantes).length ? 'Corrigez les champs signalés.' : '');
    if (Object.keys(suivantes).length) return;
    setEnvoi(true);
    try {
      unwrap(await api.POST('/auth/reset-password', { body: { token: jeton, password: motDePasse } }));
      setFini(true);
    } catch (err) {
      setErreur(messageErreur(err, 'reinitialisation'));
    }
    setEnvoi(false);
  }

  if (router.isReady && !jeton) {
    return (
      <AuthLayout titre={titre}>
        <div className="login-form">
          <h1>{titre}</h1>
          <p className="auth-msg erreur" role="alert">
            Ce lien est incomplet. Ouvrez le lien reçu par email, ou demandez-en un nouveau.
          </p>
          <Link className="btn primary block" href="/mot-de-passe-oublie">
            Demander un nouveau lien
          </Link>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout titre={titre}>
      <form className="login-form" onSubmit={soumettre} noValidate>
        <h1>{titre}</h1>
        <p className="sub">{intro}</p>

        <div role="alert" aria-live="assertive">
          {erreur && <p className="auth-msg erreur">{erreur}</p>}
        </div>

        {fini ? (
          <>
            <p className="auth-msg ok" role="status">
              {succes}
            </p>
            <Link className="btn primary block" href="/">
              Se connecter
            </Link>
          </>
        ) : (
          <>
            <TextField
              label="Nouveau mot de passe"
              type="password"
              autoComplete="new-password"
              required
              minLength={LONGUEUR}
              aide={`${LONGUEUR} caractères minimum. Une phrase de plusieurs mots est plus simple à retenir.`}
              erreur={erreurs.motDePasse}
              value={motDePasse}
              onChange={(e) => setMotDePasse(e.target.value)}
            />
            <TextField
              label="Confirmer le mot de passe"
              type="password"
              autoComplete="new-password"
              required
              erreur={erreurs.confirmation}
              value={confirmation}
              onChange={(e) => setConfirmation(e.target.value)}
            />
            <button className="btn primary block" type="submit" disabled={envoi} aria-busy={envoi || undefined}>
              {envoi ? 'Enregistrement…' : bouton}
            </button>
            <Link className="link auth-back" href="/">
              Retour à la connexion
            </Link>
          </>
        )}
      </form>
    </AuthLayout>
  );
}
