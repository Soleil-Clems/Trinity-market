import { useState } from 'react';
import Link from 'next/link';
import { ApiError, api, unwrap } from '@/shared/api/client';
import { TextField } from '@/shared/ui';
import AuthLayout from '@/features/auth/AuthLayout';
import { delaiTexte, messageErreur } from '@/features/auth/erreurs';
import { useAttente } from '@/features/auth/useAttente';

export default function MotDePasseOublie() {
  const attente = useAttente();
  const [email, setEmail] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState('');
  const [envoye, setEnvoye] = useState(false);

  async function soumettre(e) {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setErreur('Saisissez une adresse email valide, par exemple prenom.n@trinitymarket.fr.');
      return;
    }
    setEnvoi(true);
    setErreur('');
    try {
      unwrap(await api.POST('/auth/forgot-password', { body: { email: email.trim() } }));
      setEnvoye(true);
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) attente.bloquer(err.retryAfter);
      else setErreur(messageErreur(err, 'oubli'));
    }
    setEnvoi(false);
  }

  return (
    <AuthLayout titre="Mot de passe oublié">
      <form className="login-form" onSubmit={soumettre} noValidate>
        <h1>Mot de passe oublié</h1>
        <p className="sub">
          Indiquez votre email professionnel. Nous vous enverrons un lien pour choisir un nouveau mot de passe, valable
          30 minutes.
        </p>

        <div role="alert" aria-live="assertive">
          {erreur && <p className="auth-msg erreur">{erreur}</p>}
          {attente.bloque && (
            <p className="auth-msg erreur">Trop de demandes. Réessayez dans {delaiTexte(attente.restant)}.</p>
          )}
        </div>
        <div role="status">
          {envoye && (
            <p className="auth-msg ok">
              Si un compte existe pour {email.trim()}, un lien vient de lui être envoyé. Pensez à vérifier vos courriers
              indésirables.
            </p>
          )}
        </div>

        <TextField
          label="Email professionnel"
          type="email"
          autoComplete="email"
          inputMode="email"
          required
          value={email}
          aria-invalid={erreur ? true : undefined}
          onChange={(e) => setEmail(e.target.value)}
        />

        <button
          className="btn primary block"
          type="submit"
          disabled={envoi || attente.bloque}
          aria-busy={envoi || undefined}
        >
          {envoi ? 'Envoi…' : envoye ? 'Renvoyer le lien' : 'Envoyer le lien'}
        </button>
        <Link className="link auth-back" href="/">
          Retour à la connexion
        </Link>
      </form>
    </AuthLayout>
  );
}
