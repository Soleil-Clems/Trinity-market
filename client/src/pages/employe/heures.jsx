import { useState } from 'react';
import AppShell from '@/shared/layout/AppShell';
import { Table, useToast } from '@/shared/ui';
import DemandeForm from '@/features/clock/DemandeForm';
import Semaine from '@/features/clock/Semaine';
import { useTemps } from '@/features/clock/useTemps';
import { SEUIL_HEURES_SUP, addDays, analyser, duree, ecart, iso, jourCourt, lundi } from '@/features/clock/temps';
import { useMoi } from '@/features/users/hooks';

export default function MesHeures() {
  const { moi: user, equipesMoi: teams } = useMoi();
  const { now, ready, recs, conges, demander } = useTemps();
  const { notifier } = useToast();
  const [decalage, setDecalage] = useState(0);
  const [demande, setDemande] = useState(null);

  if (!ready || !user) {
    return (
      <AppShell titre="Mes heures">
        <h1 className="sr-only">Mes heures</h1>
        <p className="app-loading" role="status">
          Chargement…
        </p>
      </AppShell>
    );
  }

  const semaineDe = (k) => {
    const debut = addDays(lundi(now), k * 7);
    const fin = iso(addDays(debut, 6));
    return { from: iso(debut), to: fin < iso(now) ? fin : iso(now) };
  };
  const courante = semaineDe(decalage);
  const ligne = analyser(recs, [user], teams, courante.from, courante.to, now).lignes[0];
  const historique = [0, -1, -2, -3].map((k) => {
    const p = semaineDe(k);
    const l = analyser(recs, [user], teams, p.from, p.to, now).lignes[0];
    return { id: p.from, k, from: p.from, total: l.total, sup: l.heuresSup, jours: l.jours.length };
  });

  return (
    <AppShell titre="Mes heures">
      <header className="emp-head">
        <h1>Mes heures</h1>
        <p className="sub">
          Vos relevés tels qu&apos;ils partent en paie. Contestez une heure si elle vous semble fausse.
        </p>
      </header>

      <div className="week-nav">
        <button type="button" className="btn" onClick={() => setDecalage(decalage - 1)} disabled={decalage <= -3}>
          Semaine précédente
        </button>
        <b aria-live="polite">{decalage === 0 ? 'Cette semaine' : `Semaine du ${jourCourt(courante.from)}`}</b>
        <button type="button" className="btn" onClick={() => setDecalage(decalage + 1)} disabled={decalage >= 0}>
          Semaine suivante
        </button>
      </div>

      <section className="figures card" aria-label="Chiffres de la semaine">
        <div>
          <small>Travaillé</small>
          <b>
            {duree(ligne.total)} <span className="muted">/ {Number(user.duree) || 35}h</span>
          </b>
        </div>
        <div>
          <small>Écart au contrat</small>
          <b className={ligne.heuresSup > 0 ? 'warn' : ''}>{ecart(ligne.heuresSup)}</b>
        </div>
        <div>
          <small>Ponctualité</small>
          <b>{ligne.attendus ? `${Math.round((ligne.aHeure / ligne.attendus) * 100)} %` : '-'}</b>
          <span>{ligne.attendus ? `${ligne.aHeure} / ${ligne.attendus} arrivées à l'heure` : 'Non suivie'}</span>
        </div>
      </section>

      <section className="card pad" aria-label="Détail de la semaine">
        <Semaine
          conges={conges}
          user={user}
          teams={teams}
          recs={recs}
          now={now}
          decalage={decalage}
          onCorriger={setDemande}
        />
      </section>

      {demande && (
        <section className="card pad section-gap">
          <h2 className="flush">Contester le {jourCourt(demande)}</h2>
          <DemandeForm
            key={demande}
            user={user}
            recs={recs}
            date={demande}
            demander={demander}
            onClose={() => setDemande(null)}
            onSent={() => {
              setDemande(null);
              notifier('Demande envoyée à votre manager.');
            }}
          />
        </section>
      )}

      <section className="card pad section-gap">
        <h2 className="flush">Mes 4 dernières semaines</h2>
        <Table
          className="small-gap"
          legende="Heures des 4 dernières semaines"
          colonnes={[
            {
              id: 'semaine',
              label: 'Semaine',
              cell: (h) => <b>{h.k === 0 ? 'Cette semaine' : `Du ${jourCourt(h.from)}`}</b>,
            },
            { id: 'jours', label: 'Jours pointés', cell: (h) => h.jours, tri: (h) => h.jours },
            { id: 'total', label: 'Travaillé', cell: (h) => duree(h.total), tri: (h) => h.total },
            {
              id: 'sup',
              label: 'Écart au contrat',
              cell: (h) => (
                <span className={h.sup > SEUIL_HEURES_SUP ? 'bad-text' : h.sup > 0 ? 'warn-text' : ''}>
                  {ecart(h.sup)}
                </span>
              ),
              tri: (h) => h.sup,
            },
          ]}
          lignes={historique}
        />
      </section>
    </AppShell>
  );
}
