import { useState } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import AppShell from '@/shared/layout/AppShell';
import { TextField, useToast } from '@/shared/ui';
import JournalCorrections from '@/features/clock/JournalCorrections';
import { useTemps } from '@/features/clock/useTemps';
import {
  TYPES_CONGE,
  addDays,
  analyser,
  congeDu,
  duree,
  ecart,
  iso,
  jourCourt,
  lundi,
  toMin,
} from '@/features/clock/temps';
import { useUsers } from '@/features/users/hooks';
import { useTeams } from '@/features/teams/hooks';
import { displayName, initials } from '@/features/users/modele';

function Chargement() {
  return (
    <AppShell titre="Temps de travail" actif="equipes">
      <h1 className="sr-only">Temps de travail</h1>
      <p className="app-loading" role="status">
        Chargement…
      </p>
    </AppShell>
  );
}

export default function TempsMembre() {
  const router = useRouter();
  const id = router.isReady ? String(router.query.id || '') : null;
  const { users, ready: usersPrets } = useUsers();
  const { teams } = useTeams();
  const { now, ready, recs, store, conges, corriger } = useTemps();
  const { notifier } = useToast();
  const [decalage, setDecalage] = useState(0);
  const [edition, setEdition] = useState(null);
  const [erreurs, setErreurs] = useState({});
  const [envoi, setEnvoi] = useState(false);

  if (!ready || !usersPrets || id == null) return <Chargement />;

  const user = users.find((u) => u.id === id);
  if (!user) {
    return (
      <AppShell titre="Collaborateur introuvable" actif="equipes">
        <h1>Collaborateur introuvable</h1>
        <p className="sub">
          Il ne fait peut-être pas partie de vos équipes. <Link href="/equipes">Retour aux équipes</Link>
        </p>
      </AppShell>
    );
  }

  const debut = addDays(lundi(now), decalage * 7);
  const from = iso(debut);
  const fin = addDays(debut, 6);
  const to = iso(fin) > iso(now) ? iso(now) : iso(fin);
  const ligne = analyser(recs, [user], teams, from, to, now).lignes[0];
  const equipe = teams.find((t) => t.id === user.equipe);
  const parDate = new Map(ligne.jours.map((j) => [j.rec.date, j]));
  const dates = [];
  for (let d = debut; iso(d) <= to; d = addDays(d, 1)) {
    if ((d.getDay() + 6) % 7 < 5 || parDate.has(iso(d))) dates.push(iso(d));
  }

  function ouvrir(date) {
    const j = parDate.get(date);
    const rec = j ? j.rec : { id: `${user.id}|${date}`, userId: user.id, date, sessions: [] };
    setErreurs({});
    setEdition({
      rec,
      arrivee: rec.arrivee || user.debut || '',
      depart: rec.depart || '',
      pause: String(rec.pause ?? 60),
      motif: '',
    });
  }

  async function enregistrer(e) {
    e.preventDefault();
    const { rec, arrivee, depart, pause, motif } = edition;
    const suivantes = {};
    if (motif.trim().length < 5)
      suivantes.motif = 'Indiquez un motif d’au moins 5 caractères. Il sera conservé dans l’historique.';
    if (!arrivee) suivantes.arrivee = 'L’heure d’arrivée est obligatoire.';
    if (depart && toMin(depart) <= toMin(arrivee)) suivantes.depart = 'Le départ doit être après l’arrivée.';
    if (depart && toMin(depart) - toMin(arrivee) <= (Number(pause) || 0))
      suivantes.pause = 'La pause dépasse la durée de la journée.';
    setErreurs(suivantes);
    if (Object.keys(suivantes).length) return;
    setEnvoi(true);
    const ok = await corriger(rec, { arrivee, depart: depart || null, pause: Number(pause) || 0 }, motif.trim());
    setEnvoi(false);
    if (ok) {
      setEdition(null);
      notifier(`Pointage du ${jourCourt(rec.date)} corrigé et historisé.`);
    }
  }

  const journal = store.journal.filter((j) => j.userId === user.id);
  const contratSemaine = (Number(user.duree) || 35) * 60;
  const titreSemaine = decalage === 0 ? 'Cette semaine' : `Semaine du ${jourCourt(from)}`;

  return (
    <AppShell titre={`Temps de ${displayName(user)}`} actif="equipes">
      <header className="head">
        <div className="person">
          <span className={`avatar big ${user.roleApi === 'ADMIN' ? 'dark' : ''}`} aria-hidden="true">
            {initials(user)}
          </span>
          <div>
            <h1>{displayName(user)}</h1>
            <p className="sub">
              {equipe ? equipe.nom : 'Sans équipe'} · Contrat {user.duree} h · Créneau {user.debut} - {user.fin}
            </p>
          </div>
        </div>
        <div className="actions">
          <Link className="btn" href="/equipes">
            Équipes
          </Link>
          <Link className="btn" href={`/collaborateur?id=${user.id}`}>
            Fiche
          </Link>
        </div>
      </header>

      <div className="week-nav">
        <button type="button" className="btn" onClick={() => setDecalage(decalage - 1)} disabled={decalage <= -3}>
          Semaine précédente
        </button>
        <b aria-live="polite">{titreSemaine}</b>
        <button type="button" className="btn" onClick={() => setDecalage(decalage + 1)} disabled={decalage >= 0}>
          Semaine suivante
        </button>
      </div>

      <section className="figures card" aria-label="Chiffres de la semaine">
        <div>
          <small>Travaillé</small>
          <b>{duree(ligne.total)}</b>
          <span>sur {duree(contratSemaine)} prévues</span>
        </div>
        <div>
          <small>Écart au contrat</small>
          <b className={ligne.heuresSup > 0 ? 'warn' : ''}>{ecart(ligne.heuresSup)}</b>
          <span>jours pointés seulement</span>
        </div>
        <div>
          <small>Moyenne par jour</small>
          <b>{duree(ligne.moyJour)}</b>
          <span>{ligne.jours.length} jours pointés</span>
        </div>
        <div>
          <small>Ponctualité</small>
          <b>{ligne.attendus ? `${Math.round((ligne.aHeure / ligne.attendus) * 100)} %` : '-'}</b>
          <span>{ligne.attendus ? `${ligne.aHeure} sur ${ligne.attendus} à l'heure` : 'Pas de créneau suivi'}</span>
        </div>
      </section>

      <section className="card">
        <div className="table-wrap">
          <table className="days-table">
            <caption className="sr-only">Pointages, {titreSemaine.toLowerCase()}</caption>
            <thead>
              <tr>
                <th scope="col">Jour</th>
                <th scope="col">Arrivée</th>
                <th scope="col">Départ</th>
                <th scope="col">Pause</th>
                <th scope="col">Travaillé</th>
                <th scope="col">Signalements</th>
                <th scope="col">
                  <span className="sr-only">Action</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {dates.map((date) => {
                const j = parDate.get(date);
                const r = j?.rec;
                const enEdition = edition && edition.rec.date === date;
                const conge = congeDu(conges, user.id, date);
                return (
                  <tr key={date} className={enEdition ? 'editing' : ''}>
                    <td>
                      <b>{jourCourt(date)}</b>
                    </td>
                    <td className={j?.retard ? 'late' : ''}>
                      {r?.arrivee || '-'}
                      {j?.retard && <small>retard</small>}
                    </td>
                    <td>
                      {r
                        ? r.depart || (date === iso(now) ? 'en cours' : <span className="late">non pointé</span>)
                        : '-'}
                    </td>
                    <td>{r ? `${r.pause ?? 0} min` : '-'}</td>
                    <td>
                      {j ? (
                        duree(j.travaille)
                      ) : conge ? (
                        <span className="conge-text">{TYPES_CONGE[conge.type]}</span>
                      ) : (
                        <span className="muted">absent</span>
                      )}
                    </td>
                    <td>
                      {j?.alertes.map((a) => (
                        <span key={a.code} className={a.info ? 'flag info' : 'flag'}>
                          {a.label}
                        </span>
                      ))}
                      {r?.corrige && <span className="flag edited">Corrigé</span>}
                    </td>
                    <td className="right">
                      <button
                        type="button"
                        className="link"
                        onClick={() => ouvrir(date)}
                        aria-label={`Corriger le ${jourCourt(date)}`}
                      >
                        Corriger
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {edition && (
          <form className="correction" onSubmit={enregistrer} noValidate>
            <h2>Corriger le {jourCourt(edition.rec.date)}</h2>
            <div className="correction-grid">
              <TextField
                label="Arrivée"
                type="time"
                value={edition.arrivee}
                erreur={erreurs.arrivee}
                onChange={(e) => setEdition({ ...edition, arrivee: e.target.value })}
              />
              <TextField
                label="Départ"
                type="time"
                value={edition.depart}
                erreur={erreurs.depart}
                onChange={(e) => setEdition({ ...edition, depart: e.target.value })}
              />
              <TextField
                label="Pause (min)"
                type="number"
                min="0"
                max="240"
                value={edition.pause}
                erreur={erreurs.pause}
                onChange={(e) => setEdition({ ...edition, pause: e.target.value })}
              />
              <TextField
                className="wide"
                label="Motif de la correction (obligatoire)"
                value={edition.motif}
                erreur={erreurs.motif}
                placeholder="Ex. : oubli de pointage confirmé par le manager"
                onChange={(e) => setEdition({ ...edition, motif: e.target.value })}
              />
            </div>
            {Object.keys(erreurs).length > 0 && (
              <p className="sr-only" role="alert">
                {Object.values(erreurs).join(' ')}
              </p>
            )}
            <div className="actions">
              <button type="button" className="btn" onClick={() => setEdition(null)}>
                Annuler
              </button>
              <button type="submit" className="btn primary" disabled={envoi} aria-busy={envoi || undefined}>
                {envoi ? 'Enregistrement…' : 'Enregistrer la correction'}
              </button>
            </div>
          </form>
        )}
      </section>

      <section className="card pad section-gap">
        <h2 className="flush">Historique des corrections</h2>
        <JournalCorrections entrees={journal} users={users} vide="Aucune correction pour ce collaborateur." />
      </section>
    </AppShell>
  );
}
