import { useState } from 'react';
import Link from 'next/link';
import AppShell from '@/shared/layout/AppShell';
import { SelectField, useToast } from '@/shared/ui';
import JournalCorrections from '@/features/clock/JournalCorrections';
import { useTemps } from '@/features/clock/useTemps';
import { jourCourt } from '@/features/clock/temps';
import { useUsers } from '@/features/users/hooks';
import { displayName } from '@/features/users/modele';

export default function Corrections() {
  const { users, ready: usersPrets } = useUsers();
  const { ready, recs, store, decider } = useTemps();
  const { notifier } = useToast();
  const [membre, setMembre] = useState('');
  const [refus, setRefus] = useState({});
  const [erreurs, setErreurs] = useState({});
  const [enCours, setEnCours] = useState(null);

  if (!ready || !usersPrets) {
    return (
      <AppShell titre="Corrections">
        <h1 className="sr-only">Corrections</h1>
        <p className="app-loading" role="status">
          Chargement…
        </p>
      </AppShell>
    );
  }

  const nom = (id) => {
    const u = users.find((x) => x.id === id);
    return u ? displayName(u) : id;
  };
  const enAttente = store.demandes.filter((d) => d.statut === 'attente');
  const traitees = store.demandes.filter((d) => d.statut !== 'attente').slice(0, 5);
  const journal = membre ? store.journal.filter((j) => j.userId === membre) : store.journal;

  async function trancher(d, accepte) {
    const commentaire = (refus[d.id] || '').trim();
    if (!accepte && commentaire.length < 5) {
      setErreurs({ ...erreurs, [d.id]: 'Expliquez le refus en quelques mots, l’employé le verra.' });
      return;
    }
    setEnCours(d.id);
    const ok = await decider(d.id, accepte, commentaire);
    setEnCours(null);
    if (ok)
      notifier(
        accepte ? `Correction de ${nom(d.userId)} appliquée et historisée.` : `Demande de ${nom(d.userId)} refusée.`,
      );
  }

  const actuel = (d) => recs.find((r) => r.userId === d.userId && r.date === d.date);

  return (
    <AppShell titre="Corrections">
      <header className="head">
        <div>
          <h1>Corrections</h1>
          <p className="sub">
            Demandes des employés à arbitrer et historique de toutes les corrections, consultable en cas de contrôle.
          </p>
        </div>
      </header>

      <section className="card pad" aria-labelledby="demandes-titre">
        <div className="block-head">
          <h2 id="demandes-titre" className="flush">
            Demandes à valider
          </h2>
          <small>{enAttente.length} en attente</small>
        </div>
        {!enAttente.length && (
          <p className="muted">Aucune demande en attente. Les employés en déposent depuis leur espace.</p>
        )}
        <ul className="requests">
          {enAttente.map((d) => {
            const r = actuel(d);
            const erreurId = `refus-erreur-${d.id}`;
            return (
              <li key={d.id}>
                <div className="request-main">
                  <b>{nom(d.userId)}</b>
                  <small>
                    {jourCourt(d.date)}, déposée le {new Date(d.le).toLocaleDateString('fr-FR')}
                  </small>
                </div>
                <div className="request-change">
                  <span className="change">
                    Pointé <s>{r ? `${r.arrivee || '-'} - ${r.depart || 'non pointé'}` : 'aucun pointage'}</s>
                  </span>
                  <span className="change">
                    Demandé {d.arrivee} - {d.depart}
                  </span>
                </div>
                <p className="motif">« {d.motif} »</p>
                <div className="request-actions">
                  <input
                    aria-label={`Motif du refus pour ${nom(d.userId)}`}
                    aria-invalid={erreurs[d.id] ? true : undefined}
                    aria-describedby={erreurs[d.id] ? erreurId : undefined}
                    placeholder="Motif en cas de refus"
                    value={refus[d.id] || ''}
                    onChange={(e) => {
                      setRefus({ ...refus, [d.id]: e.target.value });
                      setErreurs({ ...erreurs, [d.id]: '' });
                    }}
                  />
                  <button type="button" className="btn" onClick={() => trancher(d, false)} disabled={enCours === d.id}>
                    Refuser
                  </button>
                  <button
                    type="button"
                    className="btn primary"
                    onClick={() => trancher(d, true)}
                    disabled={enCours === d.id}
                  >
                    Appliquer
                  </button>
                </div>
                {erreurs[d.id] && (
                  <p className="error" role="alert" id={erreurId}>
                    {erreurs[d.id]}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
        {!!traitees.length && (
          <p className="muted small-gap">
            Dernières décisions :{' '}
            {traitees.map((d) => `${nom(d.userId)} (${d.statut === 'acceptee' ? 'appliquée' : 'refusée'})`).join(', ')}
          </p>
        )}
      </section>

      <section className="card pad section-gap" aria-labelledby="historique-titre">
        <div className="block-head">
          <h2 id="historique-titre" className="flush">
            Historique des corrections
          </h2>
          <SelectField label="Collaborateur" value={membre} onChange={(e) => setMembre(e.target.value)}>
            <option value="">Tous les collaborateurs</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {displayName(u)}
              </option>
            ))}
          </SelectField>
        </div>
        <p className="muted small-gap">
          Chaque correction garde l&apos;heure d&apos;origine, la nouvelle valeur, l&apos;auteur et le motif. Les
          relevés sont conservés 3 ans, même après la suppression d&apos;un compte.
        </p>
        <JournalCorrections
          entrees={journal}
          users={users}
          avecNom
          vide="Aucune correction enregistrée. Corrigez un pointage depuis la page d'un membre, dans Équipes."
        />
        {!store.journal.length && (
          <p className="small-gap">
            <Link className="link" href="/equipes">
              Aller aux équipes
            </Link>
          </p>
        )}
      </section>
    </AppShell>
  );
}
