import { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useAuth } from '@/features/auth/AuthProvider';
import { useMoi } from '@/features/users/hooks';
import { initials } from '@/features/users/modele';
import { useMessages } from '@/features/messages/useMessages';
import { useDemandesEnAttente } from '@/features/clock/useTemps';
import { ThemeBouton } from '@/shared/ui';

const HORLOGE = (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="10" />
    <polyline points="12 6 12 12 16 14" />
  </svg>
);

const LIENS = {
  EMPLOYEE: [
    { id: 'pointer', href: '/employe', label: 'Pointer' },
    { id: 'heures', href: '/employe/heures', label: 'Mes heures' },
    { id: 'demandes', href: '/employe/demandes', label: 'Mes demandes' },
    { id: 'messages', href: '/employe/messages', label: 'Messages', compteur: 'messages' },
    { id: 'profil', href: '/employe/profil', label: 'Mon profil' },
  ],
  ENCADREMENT: [
    { id: 'dashboard', href: '/dashboard', label: 'Dashboard' },
    { id: 'supervision', href: '/supervision', label: 'Supervision' },
    { id: 'corrections', href: '/corrections', label: 'Corrections', compteur: 'demandes' },
    { id: 'conges', href: '/conges', label: 'Congés' },
    { id: 'equipes', href: '/equipes', label: 'Équipes' },
    { id: 'messages', href: '/messages', label: 'Messages', compteur: 'messages' },
    { id: 'sep' },
    { id: 'pointage', href: '/pointage', label: 'Mon pointage', icone: HORLOGE },
  ],
};

const LIBELLES_COMPTEUR = {
  messages: (n) => `${n} non lu${n > 1 ? 's' : ''}`,
  demandes: (n) => `${n} demande${n > 1 ? 's' : ''} en attente`,
};

export default function AppShell({ titre, actif, children }) {
  const router = useRouter();
  const { role, deconnecter } = useAuth();
  const { moi } = useMoi();
  const { nonLus } = useMessages();
  const enAttente = useDemandesEnAttente();
  const [menu, setMenu] = useState({ ouvert: false, chemin: router.asPath });
  const encadrant = role === 'MANAGER' || role === 'ADMIN';
  const liens = encadrant ? LIENS.ENCADREMENT : LIENS.EMPLOYEE;
  const compteurs = { messages: nonLus, demandes: encadrant ? enAttente : 0 };
  const menuOuvert = menu.ouvert && menu.chemin === router.asPath;
  const courant =
    actif ||
    liens.find(
      (l) =>
        l.href && (router.pathname === l.href || (l.href !== '/employe' && router.pathname.startsWith(`${l.href}/`))),
    )?.id;

  useEffect(() => {
    if (!menuOuvert) return undefined;
    const echap = (e) => {
      if (e.key === 'Escape') setMenu({ ouvert: false, chemin: router.asPath });
    };
    window.addEventListener('keydown', echap);
    return () => window.removeEventListener('keydown', echap);
  }, [menuOuvert, router.asPath]);

  function sortir() {
    deconnecter();
  }

  return (
    <div className="app">
      <Head>
        <title>{titre ? `${titre} · Time Manager` : 'Time Manager'}</title>
      </Head>
      <a className="skip-link" href="#contenu">
        Aller au contenu
      </a>
      <header className={`sidebar${menuOuvert ? ' ouvert' : ''}`}>
        <div className="wordmark">
          <b>Trinity Market</b>
          <small>{encadrant ? 'Time Manager' : 'Espace employé'}</small>
        </div>
        <button
          type="button"
          className="btn menu-btn"
          aria-expanded={menuOuvert}
          aria-controls="navigation-principale"
          onClick={() => setMenu({ ouvert: !menuOuvert, chemin: router.asPath })}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            {menuOuvert ? (
              <>
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </>
            ) : (
              <>
                <path d="M4 6h16" />
                <path d="M4 12h16" />
                <path d="M4 18h16" />
              </>
            )}
          </svg>
          Menu
        </button>
        <nav id="navigation-principale" aria-label="Navigation principale">
          {liens.map((l) => {
            if (l.id === 'sep') return <span key="sep" className="nav-sep" aria-hidden="true" />;
            const n = l.compteur ? compteurs[l.compteur] : 0;
            return (
              <Link key={l.id} href={l.href} aria-current={courant === l.id ? 'page' : undefined}>
                {l.icone}
                {l.label}
                {n > 0 && (
                  <span className="nav-count">
                    <span aria-hidden="true">{n}</span>
                    <span className="sr-only">, {LIBELLES_COMPTEUR[l.compteur](n)}</span>
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
        {moi && (
          <div className="me">
            <span className={`avatar big${moi.roleApi === 'ADMIN' ? ' dark' : ''}`} aria-hidden="true">
              {initials(moi)}
            </span>
            <span>
              <b>
                {moi.prenom} {moi.nom[0]}.
              </b>
              <small>{encadrant ? moi.role : moi.departement || moi.role}</small>
            </span>
            <ThemeBouton className="me-theme" />
            <button type="button" className="quit" onClick={sortir} aria-label="Se déconnecter" title="Se déconnecter">
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
            </button>
          </div>
        )}
      </header>
      <main id="contenu" className="main" tabIndex={-1}>
        <div className={`content${encadrant ? '' : ' emp-content'}`}>{children}</div>
      </main>
    </div>
  );
}
