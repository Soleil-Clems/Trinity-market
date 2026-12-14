import { useEffect, useId, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { API_BASE, ApiError } from '@/shared/api/client';
import { MOCKS_COMPLETS, reinitialiserDemo } from '@/shared/api/mocking';
import { TextField } from '@/shared/ui';
import AuthLayout from '@/features/auth/AuthLayout';
import { useAuth } from '@/features/auth/AuthProvider';
import { delaiTexte, messageErreur, messageErreurMicrosoft } from '@/features/auth/erreurs';
import { destinationApresConnexion } from '@/features/auth/routes';
import { useAttente } from '@/features/auth/useAttente';

const COMPTES_DEMO = [
  { id: 'employe', label: 'Employée', email: 'camille.m@trinitymarket.fr' },
  { id: 'manager', label: 'Manager', email: 'sophie.l@trinitymarket.fr' },
  { id: 'admin', label: 'Administrateur', email: 'alexandre.g@trinitymarket.fr' },
];

export default function Connexion() {
  const router = useRouter();
  const { statut, role, connecter } = useAuth();
  const attente = useAttente();
  const motDePasseId = useId();
  const [email, setEmail] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  const [visible, setVisible] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [erreurSaisie, setErreur] = useState('');
  const [reinit, setReinit] = useState(false);
  const erreur = erreurSaisie || messageErreurMicrosoft(router.query.error);
  const suivant = typeof router.query.suivant === 'string' ? router.query.suivant : null;

  useEffect(() => {
    if (statut === 'connecte' && router.isReady) router.replace(destinationApresConnexion(role, suivant));
  }, [statut, role, suivant, router]);

  async function soumettre(e) {
    e.preventDefault();
    if (attente.bloque) return;
    if (!email.trim() || !motDePasse) {
      setErreur('Saisissez votre email professionnel et votre mot de passe.');
      return;
    }
    setEnvoi(true);
    setErreur('');
    try {
      await connecter(email.trim(), motDePasse);
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) {
        attente.bloquer(err.retryAfter);
        setErreur('');
      } else setErreur(messageErreur(err));
      setEnvoi(false);
    }
  }

  function microsoft() {
    if (MOCKS_COMPLETS) {
      const compte = email.trim() || COMPTES_DEMO[0].email;
      router.push({
        pathname: '/connexion-microsoft',
        query: { code: `demo:${compte}`, state: 'demo', ...(suivant ? { suivant } : {}) },
      });
      return;
    }
    window.location.assign(new URL(`${API_BASE}/auth/microsoft`, window.location.origin).href);
  }

  async function reinitialiser() {
    await reinitialiserDemo();
    setReinit(true);
  }

  const erreurId = `${motDePasseId}-erreur`;

  return (
    <AuthLayout titre="Connexion">
      <form className="login-form" onSubmit={soumettre} noValidate aria-describedby={erreur ? erreurId : undefined}>
        <h1>Connexion</h1>
        <p className="sub">Pointez, suivez vos heures et pilotez vos équipes.</p>

        {suivant && statut !== 'connecte' && <p className="muted">Connectez-vous pour accéder à la page demandée.</p>}

        <div role="alert" aria-live="assertive">
          {erreur && (
            <p className="auth-msg erreur" id={erreurId}>
              {erreur}
            </p>
          )}
          {attente.bloque && (
            <p className="auth-msg erreur">Trop de tentatives. Réessayez dans {delaiTexte(attente.restant)}.</p>
          )}
        </div>

        <TextField
          label="Email professionnel"
          type="email"
          name="email"
          autoComplete="username"
          inputMode="email"
          required
          value={email}
          aria-invalid={erreur ? true : undefined}
          onChange={(e) => setEmail(e.target.value)}
        />

        <div className="field">
          <label htmlFor={motDePasseId}>Mot de passe</label>
          <span className="pw">
            <input
              id={motDePasseId}
              name="password"
              type={visible ? 'text' : 'password'}
              autoComplete="current-password"
              required
              value={motDePasse}
              aria-invalid={erreur ? true : undefined}
              onChange={(e) => setMotDePasse(e.target.value)}
            />
            <button
              type="button"
              onClick={() => setVisible(!visible)}
              aria-pressed={visible}
              aria-controls={motDePasseId}
            >
              {visible ? 'Masquer' : 'Afficher'}
              <span className="sr-only"> le mot de passe</span>
            </button>
          </span>
        </div>

        <div className="options">
          <Link className="link" href="/mot-de-passe-oublie">
            Mot de passe oublié ?
          </Link>
        </div>

        <button
          className="btn primary block"
          type="submit"
          disabled={envoi || attente.bloque}
          aria-busy={envoi || undefined}
        >
          {envoi ? 'Connexion en cours…' : 'Se connecter'}
        </button>

        <p className="or">ou</p>

        <button type="button" className="btn block" onClick={microsoft} disabled={envoi}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <rect width="7.5" height="7.5" fill="#f25022" />
            <rect x="8.5" width="7.5" height="7.5" fill="#7fba00" />
            <rect y="8.5" width="7.5" height="7.5" fill="#00a4ef" />
            <rect x="8.5" y="8.5" width="7.5" height="7.5" fill="#ffb900" />
          </svg>
          Se connecter avec Microsoft
        </button>

        {MOCKS_COMPLETS && (
          <div className="demo-accounts">
            <p>Démonstration : choisissez un compte, n&apos;importe quel mot de passe fonctionne.</p>
            <div className="actions">
              {COMPTES_DEMO.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className="btn"
                  onClick={() => {
                    setEmail(c.email);
                    setMotDePasse('demonstration');
                    setErreur('');
                  }}
                >
                  {c.label}
                </button>
              ))}
            </div>
            <button type="button" className="link reset-demo" onClick={reinitialiser}>
              {reinit ? 'Données de démonstration réinitialisées' : 'Réinitialiser les données de démonstration'}
            </button>
          </div>
        )}
      </form>
    </AuthLayout>
  );
}
