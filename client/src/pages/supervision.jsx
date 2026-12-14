import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import AppShell from '@/shared/layout/AppShell';
import { Segmented, SelectField, TextField } from '@/shared/ui';
import { useTemps } from '@/features/clock/useTemps';
import {
  SEUIL_HEURES_SUP,
  TYPES_CONGE,
  addDays,
  analyser,
  congeDu,
  duree,
  iso,
  jourCourt,
  lundi,
  toMin,
  travaille,
} from '@/features/clock/temps';
import { useUsers } from '@/features/users/hooks';
import { useTeams } from '@/features/teams/hooks';
import { JOURS, displayName, initials } from '@/features/users/modele';

const STATUTS = {
  poste: { label: 'En poste', classe: 'poste' },
  pause: { label: 'En pause', classe: 'pause' },
  parti: { label: 'Parti', classe: 'parti' },
  conge: { label: 'En congé', classe: 'conge' },
  attendu: { label: 'Pas encore arrivé', classe: 'attendu' },
  absent: { label: 'Absent', classe: 'absent' },
  repos: { label: 'Repos', classe: 'attendu' },
};

const ONGLETS = [
  { id: '', label: 'Tous' },
  { id: 'poste', label: 'En poste' },
  { id: 'conge', label: 'En congé' },
  { id: 'absent', label: 'Absents' },
];

export default function Supervision() {
  const router = useRouter();
  const { users, ready: usersPrets } = useUsers();
  const { teams } = useTeams();
  const { now, ready, recs, conges, store } = useTemps();
  const [equipe, setEquipe] = useState('');
  const [onglet, setOnglet] = useState('');
  const [q, setQ] = useState('');

  if (!ready || !usersPrets) {
    return (
      <AppShell titre="Supervision">
        <h1 className="sr-only">Supervision</h1>
        <p className="app-loading" role="status">
          Chargement…
        </p>
      </AppShell>
    );
  }

  const today = iso(now);
  const maintenant = now.getHours() * 60 + now.getMinutes();
  const jourSemaine = (now.getDay() + 6) % 7;
  const nomEquipe = (id) => teams.find((t) => t.id === id)?.nom || 'Sans équipe';
  const membresEquipe = equipe ? new Set(teams.find((t) => t.id === equipe)?.membres || []) : null;

  const lignes = users
    .filter((u) => u.equipe && (!membresEquipe || membresEquipe.has(u.id)))
    .map((u) => {
      const r = recs.find((x) => x.userId === u.id && x.date === today);
      const conge = congeDu(conges, u.id, today);
      let statut;
      if (conge) statut = 'conge';
      else if (jourSemaine > 4 && !r) statut = 'repos';
      else if (r?.depart) statut = 'parti';
      else if (r) statut = r.pauseDepuis ? 'pause' : 'poste';
      else statut = maintenant < (toMin(u.debut) ?? 540) ? 'attendu' : 'absent';
      const retard = Boolean(r) && toMin(r.arrivee) > (toMin(u.debut) ?? 540) + 5;
      const lieu = u.teletravail.includes(JOURS[jourSemaine]) ? 'Télétravail' : 'Sur site';
      return { u, r, conge, statut, retard, lieu, cumul: r ? travaille(r, now) : null };
    });

  const compte = (s) =>
    lignes.filter((l) => (s === 'poste' ? ['poste', 'pause'].includes(l.statut) : l.statut === s)).length;
  const visibles = lignes.filter(
    (l) =>
      (!onglet || (onglet === 'poste' ? ['poste', 'pause'].includes(l.statut) : l.statut === onglet)) &&
      `${displayName(l.u)} ${l.u.role}`.toLowerCase().includes(q.toLowerCase()),
  );
  const membresIds = new Set(lignes.map((l) => l.u.id));
  const demandes = store.demandes.filter((d) => d.statut === 'attente' && membresIds.has(d.userId));
  const presents = compte('poste');

  const vendredi = addDays(lundi(now), 4);
  vendredi.setHours(18, 0, 0, 0);
  const cloture = now > vendredi ? addDays(vendredi, 7) : vendredi;
  const joursRestants = Math.round(
    (new Date(cloture.getFullYear(), cloture.getMonth(), cloture.getDate()) -
      new Date(now.getFullYear(), now.getMonth(), now.getDate())) /
      86400000,
  );
  const urgence = joursRestants <= 0 ? 'bad' : joursRestants === 1 ? 'warn' : '';
  const membres = lignes.map((l) => l.u);
  const semaine = analyser(recs, membres, teams, iso(lundi(now)), today, now);
  const ouvertes = recs.filter((r) => membresIds.has(r.userId) && !r.depart && r.date < today);
  const avecInfraction = semaine.lignes.filter(
    (l) => l.jours.some((j) => j.alertes.some((a) => !a.info)) || l.alertesSemaine.length,
  );
  const auDela = semaine.lignes.filter((l) => l.supMax > SEUIL_HEURES_SUP);
  const nomDe = (id) => {
    const u = users.find((x) => x.id === id);
    return u ? displayName(u) : id;
  };
  const noms = (ids) => {
    const uniques = [...new Set(ids)].map(nomDe);
    return uniques.length > 2
      ? `${uniques.slice(0, 2).join(', ')} et ${uniques.length - 2} autre${uniques.length > 3 ? 's' : ''}`
      : uniques.join(', ');
  };
  const bloquants = [
    {
      id: 'demandes',
      n: demandes.length,
      label: 'demande de correction en attente',
      pluriel: 'demandes de correction en attente',
      qui: noms(demandes.map((d) => d.userId)),
      href: '/corrections',
    },
    {
      id: 'ouvertes',
      n: ouvertes.length,
      label: 'départ non pointé',
      pluriel: 'départs non pointés',
      qui: noms(ouvertes.map((r) => r.userId)),
      href: ouvertes[0] ? `/temps?id=${ouvertes[0].userId}` : null,
    },
    {
      id: 'infractions',
      n: avecInfraction.length,
      label: 'collaborateur avec une infraction légale',
      pluriel: 'collaborateurs avec une infraction légale',
      qui: noms(avecInfraction.map((l) => l.user.id)),
      href: avecInfraction[0] ? `/temps?id=${avecInfraction[0].user.id}` : null,
    },
    {
      id: 'sup',
      n: auDela.length,
      label: 'collaborateur au-delà de 8 h sup',
      pluriel: 'collaborateurs au-delà de 8 h sup',
      qui: noms(auDela.map((l) => l.user.id)),
      href: auDela[0] ? `/temps?id=${auDela[0].user.id}` : null,
    },
  ];
  const restants = bloquants.filter((b) => b.n > 0).length;
  const retards = lignes.filter((l) => l.retard).length;

  return (
    <AppShell titre="Supervision">
      <header className="head">
        <div>
          <h1>Supervision</h1>
          <p className="sub">Qui est en poste maintenant, et les demandes à traiter.</p>
        </div>
        <div className="actions">
          <SelectField label="Équipe" className="sup-team" value={equipe} onChange={(e) => setEquipe(e.target.value)}>
            <option value="">Toutes les équipes</option>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.nom}
              </option>
            ))}
          </SelectField>
          <form
            className="sup-correct"
            onSubmit={(e) => {
              e.preventDefault();
              const id = new FormData(e.currentTarget).get('collaborateur');
              if (id) router.push(`/temps?id=${id}`);
            }}
          >
            <SelectField label="Corriger le pointage de" name="collaborateur" className="sup-pick" defaultValue="">
              <option value="">Choisir un collaborateur</option>
              {lignes.map((l) => (
                <option key={l.u.id} value={l.u.id}>
                  {displayName(l.u)}
                </option>
              ))}
            </SelectField>
            <button type="submit" className="btn primary">
              Corriger
            </button>
          </form>
        </div>
      </header>

      <section className="stats" aria-label="Situation en direct">
        <div className="card stat">
          <span>En poste maintenant</span>
          <b className="g">
            {presents} <span className="muted">/ {lignes.length}</span>
          </b>
          <div className="bar" aria-hidden="true">
            <i
              style={{
                width: `${lignes.length ? (presents / lignes.length) * 100 : 0}%`,
                background: 'var(--tertiary)',
              }}
            />
          </div>
        </div>
        <div className="card stat">
          <span>En congé ou absents</span>
          <b>
            {compte('conge')} <span className="muted">en congé</span> · {compte('absent')}{' '}
            <span className="muted">absent{compte('absent') > 1 ? 's' : ''}</span>
          </b>
        </div>
        <div className="card stat">
          <span>Retards aujourd&apos;hui</span>
          <b className={retards ? 'a' : ''}>{retards}</b>
        </div>
      </section>

      <section className="sup">
        <div className="card pad">
          <div className="toolbar">
            <TextField
              label="Rechercher"
              type="search"
              className="toolbar-search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <Segmented
              label="Filtrer par statut"
              className="tabs"
              valeur={onglet}
              onChange={setOnglet}
              options={ONGLETS.map((o) => ({ id: o.id, label: `${o.label} (${o.id ? compte(o.id) : lignes.length})` }))}
            />
          </div>

          <div className="table-wrap">
            <table>
              <caption className="sr-only">Présence du jour</caption>
              <thead>
                <tr>
                  <th scope="col">Collaborateur</th>
                  <th scope="col">Arrivée</th>
                  <th scope="col">Statut</th>
                  <th scope="col">Cumul du jour</th>
                </tr>
              </thead>
              <tbody>
                {visibles.map((l) => (
                  <tr key={l.u.id}>
                    <td>
                      <Link href={`/temps?id=${l.u.id}`} className="person">
                        <span className={`avatar ${l.u.roleApi === 'ADMIN' ? 'dark' : ''}`} aria-hidden="true">
                          {initials(l.u)}
                        </span>
                        <span>
                          <b>{displayName(l.u)}</b>
                          <small>{equipe ? l.u.role : nomEquipe(l.u.equipe)}</small>
                        </span>
                      </Link>
                    </td>
                    <td>
                      {l.r ? (
                        <b className={l.retard ? 'bad-text' : ''}>{l.r.arrivee}</b>
                      ) : (
                        <span className="muted">-</span>
                      )}
                      <small>
                        {l.conge
                          ? TYPES_CONGE[l.conge.type]
                          : l.statut === 'repos'
                            ? 'Week-end'
                            : `${l.lieu} · prévu ${l.u.debut}`}
                      </small>
                    </td>
                    <td className={`sp-${STATUTS[l.statut].classe}`}>
                      {STATUTS[l.statut].label}
                      {l.retard && l.statut !== 'parti' ? ', en retard' : ''}
                    </td>
                    <td>
                      <b>{l.cumul != null ? duree(l.cumul) : ''}</b>
                    </td>
                  </tr>
                ))}
                {!visibles.length && (
                  <tr>
                    <td colSpan={4} className="empty">
                      Personne dans cette catégorie.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <aside className="side" aria-label="À traiter">
          <div className="card pad">
            <div className="block-head">
              <h2>Demandes à valider</h2>
              <small className={demandes.length ? 'a' : ''}>{demandes.length} en attente</small>
            </div>
            {demandes.slice(0, 4).map((d) => {
              const u = users.find((x) => x.id === d.userId);
              return (
                <div className="req" key={d.id}>
                  <div className="person">
                    <span className="avatar" aria-hidden="true">
                      {u ? initials(u) : '?'}
                    </span>
                    <span>
                      <b>{u ? displayName(u) : d.userId}</b>
                      <small>Correction du {jourCourt(d.date)}</small>
                    </span>
                  </div>
                  <div className="req-box">
                    <b>
                      {d.arrivee} - {d.depart}
                    </b>
                    <small>« {d.motif} »</small>
                  </div>
                </div>
              );
            })}
            {!demandes.length && (
              <p className="muted">Aucune demande en attente pour {equipe ? 'cette équipe' : 'les équipes'}.</p>
            )}
            <Link className="btn sup-all" href="/corrections">
              Traiter les demandes
            </Link>
          </div>

          <div className={`card pad paie${restants ? '' : ' ready'}`}>
            <div className="block-head">
              <h2>Clôture de la paie</h2>
              <small className={urgence}>{joursRestants <= 0 ? "Aujourd'hui" : `J-${joursRestants}`}</small>
            </div>
            <p className="paie-when">
              {jourCourt(iso(cloture))} à 18h00{equipe ? `, ${nomEquipe(equipe)}` : ', toutes les équipes'}
            </p>
            {restants === 0 ? (
              <p className="paie-ok">Prêt pour la paie. Rien ne bloque cette semaine.</p>
            ) : (
              <>
                <p className="paie-sum">
                  {restants} point{restants > 1 ? 's' : ''} à régler avant la clôture
                </p>
                <ul className="paie-list">
                  {bloquants.map((bl) => (
                    <li key={bl.id} className={bl.n ? 'todo' : 'done'}>
                      <span className="paie-n">{bl.n}</span>
                      <span className="paie-txt">
                        <b>{bl.n > 1 ? bl.pluriel : bl.label}</b>
                        {bl.n > 0 && bl.qui && <small>{bl.qui}</small>}
                      </span>
                      {bl.n > 0 && bl.href && (
                        <Link className="link" href={bl.href}>
                          Traiter
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </aside>
      </section>
    </AppShell>
  );
}
