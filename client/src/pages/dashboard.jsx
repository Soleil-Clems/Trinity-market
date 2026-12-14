import { useState } from 'react';
import Link from 'next/link';
import AppShell from '@/shared/layout/AppShell';
import { SelectField, Table, TextField } from '@/shared/ui';
import Kpis from '@/features/dashboard/Kpis';
import { useAuth } from '@/features/auth/AuthProvider';
import { peut } from '@/features/auth/routes';
import { useTemps } from '@/features/clock/useTemps';
import { alertes, analyser, iso, jourCourt, periode } from '@/features/clock/temps';
import { useUsers } from '@/features/users/hooks';
import { useTeams } from '@/features/teams/hooks';
import { ROLES, displayName, initials } from '@/features/users/modele';

const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const MAX_COLUMNS = 7;
const COLUMNS_KEY = 'tm-next-columns';
const DEFAULT_COLUMNS = ['collaborateur', 'role', 'departement', 'pointage'];
const POINTAGES = { fait: 'Pointé', afaire: 'Pas encore pointé' };

const COLUMNS = [
  {
    id: 'collaborateur',
    label: 'Collaborateur',
    locked: true,
    tri: (u) => displayName(u),
    cell: (u) => (
      <Link href={`/collaborateur?id=${u.id}`} className="person">
        <span className={`avatar ${u.roleApi === 'ADMIN' ? 'dark' : ''}`} aria-hidden="true">
          {initials(u)}
        </span>
        <span>
          <b>{displayName(u)}</b>
          <small>{u.email}</small>
        </span>
      </Link>
    ),
  },
  { id: 'matricule', label: 'Matricule', tri: (u) => u.matricule, cell: (u) => u.matricule },
  {
    id: 'role',
    label: 'Rôle',
    tri: (u) => u.role,
    cell: (u) => <span className={`role-${ROLES.indexOf(u.role)}`}>{u.role}</span>,
  },
  { id: 'departement', label: 'Département / Équipe', tri: (u) => u.departement, cell: (u) => u.departement || '-' },
  { id: 'telephone', label: 'Téléphone', cell: (u) => u.telephone || '-' },
  { id: 'horaires', label: 'Horaires', tri: (u) => u.debut, cell: (u) => `${u.debut || '-'} - ${u.fin || '-'}` },
  { id: 'teletravail', label: 'Télétravail', cell: (u) => (u.teletravail.length ? u.teletravail.join(', ') : '-') },
  {
    id: 'pointage',
    label: 'Aujourd’hui',
    tri: (u) => u.pointage,
    cell: (u) => <span className={`st-${u.pointage}`}>{POINTAGES[u.pointage]}</span>,
  },
];

function colonnesEnregistrees() {
  try {
    const saved = JSON.parse(localStorage.getItem(COLUMNS_KEY));
    const ids = COLUMNS.map((c) => c.id);
    if (Array.isArray(saved) && saved.length <= MAX_COLUMNS && saved.every((id) => ids.includes(id))) {
      return saved.includes('collaborateur') ? saved : ['collaborateur', ...saved].slice(0, MAX_COLUMNS);
    }
  } catch {}
  return null;
}

export default function Dashboard() {
  const { role: monRole } = useAuth();
  const { users, ready: usersPrets } = useUsers();
  const { teams } = useTeams();
  const { now, ready, recs } = useTemps();
  const [q, setQ] = useState('');
  const [role, setRole] = useState('');
  const [statut, setStatut] = useState('');
  const [choix, setChoix] = useState(null);

  const visible =
    choix || (typeof window === 'undefined' ? DEFAULT_COLUMNS : colonnesEnregistrees() || DEFAULT_COLUMNS);
  const shown = COLUMNS.filter((c) => visible.includes(c.id));
  const full = visible.length >= MAX_COLUMNS;

  function toggle(id) {
    const next = visible.includes(id) ? visible.filter((x) => x !== id) : [...visible, id];
    setChoix(next);
    try {
      localStorage.setItem(COLUMNS_KEY, JSON.stringify(next));
    } catch {}
  }

  const today = now ? iso(now) : '';
  const lignes = users.map((u) => ({
    ...u,
    pointage: recs.some((r) => r.userId === u.id && r.date === today) ? 'fait' : 'afaire',
  }));
  const rows = lignes.filter(
    (u) =>
      norm(`${displayName(u)} ${u.email} ${u.matricule}`).includes(norm(q)) &&
      (!role || u.role === role) &&
      (!statut || u.pointage === statut),
  );
  const semaine = now ? periode('semaine', now) : null;
  const analyse = ready && usersPrets ? analyser(recs, users, teams, semaine.from, semaine.to, now) : null;
  const aTraiter = analyse ? alertes(analyse) : [];

  return (
    <AppShell titre="Dashboard">
      <header className="head">
        <div>
          <h1>Dashboard</h1>
          <p className="sub">Gérez les accès et les rôles de vos collaborateurs en toute simplicité.</p>
        </div>
        {peut.creerCollaborateur(monRole) && (
          <Link className="btn primary" href="/collaborateur?id=nouveau">
            + Ajouter un collaborateur
          </Link>
        )}
      </header>

      {analyse && (
        <Kpis
          analyse={analyse}
          titre={monRole === 'ADMIN' ? 'Semaine en cours, toutes équipes' : 'Semaine en cours, vos équipes'}
        />
      )}

      {analyse && (
        <section className="card todo" aria-labelledby="a-traiter">
          <div className="todo-head">
            <h2 id="a-traiter">À traiter</h2>
            <small>
              {aTraiter.length} signalement{aTraiter.length > 1 ? 's' : ''} cette semaine
            </small>
          </div>
          <ul>
            {aTraiter.slice(0, 6).map((a, i) => (
              <li key={i}>
                <span className={a.info ? 'sev info' : 'sev'} aria-hidden="true" />
                <span className="todo-when">{a.date ? jourCourt(a.date) : 'Semaine'}</span>
                <Link href={`/temps?id=${a.user.id}`} className="todo-who">
                  {displayName(a.user)}
                </Link>
                <span className="todo-what">{a.label}</span>
                <Link
                  href={`/temps?id=${a.user.id}`}
                  className="todo-go"
                  aria-label={`Ouvrir les heures de ${displayName(a.user)}`}
                >
                  Ouvrir
                </Link>
              </li>
            ))}
            {!aTraiter.length && <li className="empty">Rien à signaler cette semaine.</li>}
          </ul>
        </section>
      )}

      <section id="collaborateurs" aria-labelledby="titre-collaborateurs">
        <h2 id="titre-collaborateurs" className="sr-only">
          Collaborateurs
        </h2>
        <div className="toolbar">
          <TextField
            className="toolbar-search"
            label="Rechercher"
            type="search"
            placeholder="Nom, email ou matricule"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <SelectField label="Rôle" value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="">Tous les rôles</option>
            {ROLES.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </SelectField>
          <SelectField label="Pointage du jour" value={statut} onChange={(e) => setStatut(e.target.value)}>
            <option value="">Tous</option>
            {Object.entries(POINTAGES).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </SelectField>
          <details className="cols">
            <summary className="btn">
              Colonnes ({visible.length}/{MAX_COLUMNS})
            </summary>
            <fieldset className="cols-menu card">
              <legend className="sr-only">Colonnes affichées</legend>
              {COLUMNS.map((c) => (
                <label key={c.id} className="check">
                  <input
                    type="checkbox"
                    checked={visible.includes(c.id)}
                    disabled={c.locked || (!visible.includes(c.id) && full)}
                    onChange={() => toggle(c.id)}
                  />
                  {c.label}
                </label>
              ))}
              <small>7 colonnes maximum.</small>
            </fieldset>
          </details>
        </div>

        <div className="card">
          <Table
            legende="Collaborateurs"
            colonnes={shown}
            lignes={rows}
            parPage={10}
            vide={usersPrets ? 'Aucun collaborateur ne correspond.' : 'Chargement…'}
            pied={
              <>
                <b>{rows.length}</b> collaborateur{rows.length > 1 ? 's' : ''} sur <b>{users.length}</b>
              </>
            }
          />
        </div>
      </section>
    </AppShell>
  );
}
