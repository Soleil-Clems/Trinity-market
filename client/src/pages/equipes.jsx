import { useState } from 'react';
import Link from 'next/link';
import AppShell from '@/shared/layout/AppShell';
import { Segmented, SelectField, TextField, useToast } from '@/shared/ui';
import { ApiError } from '@/shared/api/client';
import { useAuth } from '@/features/auth/AuthProvider';
import { peut } from '@/features/auth/routes';
import { useTemps } from '@/features/clock/useTemps';
import { PERIODES, analyser, duree, periode } from '@/features/clock/temps';
import { useUsers } from '@/features/users/hooks';
import { useCreerEquipe, useTeams } from '@/features/teams/hooks';
import { DEPARTEMENTS, displayName, initials } from '@/features/users/modele';

function CarteMembre({ ligne, manager }) {
  const { user } = ligne;
  const signalements =
    ligne.jours.reduce((acc, j) => acc + j.alertes.filter((a) => !a.info).length, 0) + ligne.alertesSemaine.length;
  return (
    <div className={`org-card member${manager ? ' lead' : ''}`}>
      <Link href={`/temps?id=${user.id}`} className="org-person">
        <span className={`avatar ${user.roleApi === 'ADMIN' ? 'dark' : ''}`} aria-hidden="true">
          {initials(user)}
        </span>
        <span>
          <b>{displayName(user)}</b>
          <small>
            {manager && <span className="sr-only">Manager, </span>}
            {duree(ligne.total)}
            {signalements ? (
              <span className="bad-text">
                {' '}
                · {signalements} alerte{signalements > 1 ? 's' : ''}
              </span>
            ) : null}
          </small>
        </span>
      </Link>
    </div>
  );
}

function NouvelleEquipe({ users, onFermer, onCreee }) {
  const creerEquipe = useCreerEquipe();
  const { erreur } = useToast();
  const [creation, setCreation] = useState({ nom: '', departement: DEPARTEMENTS[0], manager: '', creneaux: true });
  const managerChoisi = users.find((u) => u.id === creation.manager);
  const valide = creation.nom.trim().length >= 2 && creation.manager;

  async function creer(e) {
    e.preventDefault();
    try {
      await creerEquipe.mutateAsync(creation);
      onCreee(creation);
    } catch (err) {
      erreur(err instanceof ApiError ? err.fields[0]?.message || err.message : 'Création impossible.');
    }
  }

  return (
    <form className="card nt" onSubmit={creer}>
      <div className="nt-fields">
        <div>
          <h2 className="flush">Nouvelle équipe</h2>
          <p className="sub">Elle apparaîtra dans l&apos;organigramme, sous son département.</p>
        </div>

        <TextField
          className="nt-name"
          label="Nom de l’équipe"
          required
          value={creation.nom}
          onChange={(e) => setCreation({ ...creation, nom: e.target.value })}
          placeholder="Renforts Black Friday"
        />

        <fieldset className="nt-group">
          <legend>Département</legend>
          <div className="nt-chips">
            {DEPARTEMENTS.map((d) => (
              <button
                type="button"
                key={d}
                aria-pressed={creation.departement === d}
                onClick={() => setCreation({ ...creation, departement: d })}
              >
                {d}
              </button>
            ))}
          </div>
        </fieldset>

        <SelectField
          label="Manager"
          required
          value={creation.manager}
          onChange={(e) => setCreation({ ...creation, manager: e.target.value })}
        >
          <option value="">Choisir un manager</option>
          {users
            .filter((u) => u.roleApi !== 'EMPLOYEE')
            .map((u) => (
              <option key={u.id} value={u.id}>
                {displayName(u)} · {u.role}
              </option>
            ))}
        </SelectField>

        <label className="nt-switch">
          <input
            type="checkbox"
            role="switch"
            checked={creation.creneaux}
            onChange={(e) => setCreation({ ...creation, creneaux: e.target.checked })}
          />
          <span className="nt-track" aria-hidden="true" />
          <span className="nt-switch-text">
            Suivre la ponctualité sur créneau
            <small>Pour les équipes à horaires fixes : service client, entrepôt.</small>
          </span>
        </label>

        <div className="actions">
          <button type="button" className="btn" onClick={onFermer}>
            Annuler
          </button>
          <button
            type="submit"
            className="btn primary"
            disabled={!valide || creerEquipe.isPending}
            aria-busy={creerEquipe.isPending || undefined}
          >
            Créer l&apos;équipe
          </button>
        </div>
      </div>

      <div className="nt-preview" aria-hidden="true">
        <span className="nt-preview-label">Aperçu dans l&apos;organigramme</span>
        <div className="org">
          <ul>
            <li>
              <div className="org-card dep static">
                <b>{creation.departement}</b>
              </div>
              <ul>
                <li>
                  <div className="org-card team nt-new">
                    <b>{creation.nom.trim() || 'Nom de l’équipe'}</b>
                    <small>{creation.creneaux ? 'Ponctualité suivie' : 'Horaires libres'}</small>
                  </div>
                  <ul>
                    <li>
                      <div className="org-card member lead">
                        <span className="org-person">
                          <span className="avatar">{managerChoisi ? initials(managerChoisi) : '?'}</span>
                          <span>
                            <b>{managerChoisi ? displayName(managerChoisi) : 'Manager'}</b>
                            <small>Manager</small>
                          </span>
                        </span>
                      </div>
                    </li>
                  </ul>
                </li>
              </ul>
            </li>
          </ul>
        </div>
      </div>
    </form>
  );
}

export default function Equipes() {
  const { role } = useAuth();
  const { users, ready: usersPrets } = useUsers();
  const { teams } = useTeams();
  const { now, ready, recs } = useTemps();
  const { notifier } = useToast();
  const [cle, setCle] = useState('semaine');
  const [ouverts, setOuverts] = useState(null);
  const [fermants, setFermants] = useState([]);
  const [creation, setCreation] = useState(false);

  if (!ready || !usersPrets) {
    return (
      <AppShell titre="Équipes">
        <h1 className="sr-only">Équipes</h1>
        <p className="app-loading" role="status">
          Chargement…
        </p>
      </AppShell>
    );
  }

  const departements = [
    ...DEPARTEMENTS.filter((d) => teams.some((t) => t.departement === d)),
    ...new Set(teams.map((t) => t.departement).filter((d) => d && !DEPARTEMENTS.includes(d))),
  ];
  const deplies = ouverts ?? (departements.length === 1 ? departements : []);
  const { from, to } = periode(cle, now);
  const parEquipe = new Map(
    teams.map((t) => [
      t.id,
      analyser(
        recs,
        users.filter((u) => t.membres.includes(u.id)),
        teams,
        from,
        to,
        now,
      ),
    ]),
  );

  function basculer(d, ouvert) {
    if (!ouvert) {
      setFermants((f) => f.filter((x) => x !== d));
      setOuverts([...deplies, d]);
      return;
    }
    setOuverts(deplies.filter((x) => x !== d));
    setFermants((f) => [...f, d]);
    setTimeout(() => setFermants((f) => f.filter((x) => x !== d)), 260);
  }

  function toutBasculer() {
    if (deplies.length === departements.length) {
      setOuverts([]);
      setFermants(deplies);
      setTimeout(() => setFermants([]), 260);
    } else {
      setFermants([]);
      setOuverts(departements);
    }
  }

  return (
    <AppShell titre="Équipes">
      <header className="head">
        <div>
          <h1>Équipes</h1>
          <p className="sub">
            {role === 'ADMIN'
              ? 'L’organisation de Trinity Market, du département jusqu’à chaque collaborateur.'
              : 'Vos équipes, jusqu’à chaque collaborateur.'}
          </p>
        </div>
        <div className="actions">
          <Segmented label="Période" options={PERIODES} valeur={cle} onChange={setCle} />
          <button type="button" className="btn" onClick={toutBasculer}>
            {deplies.length === departements.length ? 'Tout replier' : 'Tout déplier'}
          </button>
          {peut.creerEquipe(role) && (
            <button type="button" className="btn primary" onClick={() => setCreation(true)}>
              Nouvelle équipe
            </button>
          )}
        </div>
      </header>

      {creation && (
        <NouvelleEquipe
          users={users}
          onFermer={() => setCreation(false)}
          onCreee={(e) => {
            setCreation(false);
            setOuverts(deplies.includes(e.departement) ? deplies : [...deplies, e.departement]);
            notifier(`Équipe ${e.nom.trim()} créée.`);
          }}
        />
      )}

      <section className="card org-wrap" aria-label="Organigramme">
        <div className="org">
          <ul>
            <li>
              <div className="org-card root">
                <b>Trinity Market</b>
              </div>
              <ul>
                {departements.map((d) => {
                  const ouvert = deplies.includes(d);
                  const fermant = fermants.includes(d);
                  return (
                    <li key={d} className={ouvert ? 'open' : undefined}>
                      <button
                        type="button"
                        className="org-card dep"
                        aria-expanded={ouvert}
                        onClick={() => basculer(d, ouvert)}
                      >
                        <b>{d}</b>
                        <span className="org-toggle" aria-hidden="true">
                          {ouvert ? '−' : '+'}
                        </span>
                      </button>
                      {(ouvert || fermant) && (
                        <ul className={fermant ? 'closing' : undefined}>
                          {teams
                            .filter((t) => t.departement === d)
                            .map((t) => {
                              const a = parEquipe.get(t.id);
                              const manager = users.find((u) => u.id === t.manager);
                              const lead = a.lignes.find((l) => l.user.id === t.manager);
                              const autres = a.lignes.filter((l) => l.user.id !== t.manager);
                              return (
                                <li key={t.id}>
                                  <div className="org-card team">
                                    <b>{t.nom}</b>
                                    {a.infractions > 0 && (
                                      <small className="bad-text">
                                        {a.infractions} alerte{a.infractions > 1 ? 's' : ''}
                                      </small>
                                    )}
                                  </div>
                                  <ul>
                                    <li>
                                      {lead ? (
                                        <CarteMembre ligne={lead} manager />
                                      ) : (
                                        <div className="org-card member lead">
                                          <span className="org-person">
                                            <span className="avatar" aria-hidden="true">
                                              {manager ? initials(manager) : '?'}
                                            </span>
                                            <span>
                                              <b>{manager ? displayName(manager) : 'Manager'}</b>
                                              <small>Manager</small>
                                            </span>
                                          </span>
                                        </div>
                                      )}
                                      {autres.length > 0 && (
                                        <ul className="stack">
                                          {autres.map((l) => (
                                            <li key={l.user.id}>
                                              <CarteMembre ligne={l} />
                                            </li>
                                          ))}
                                        </ul>
                                      )}
                                    </li>
                                  </ul>
                                </li>
                              );
                            })}
                        </ul>
                      )}
                    </li>
                  );
                })}
              </ul>
            </li>
          </ul>
        </div>
      </section>
    </AppShell>
  );
}
