import { useState } from 'react';
import { useHorloge } from '@/shared/useHorloge';
import { analyser, duree, ecart, iso, jourCourt, lundi, pad } from './temps';

export default function PointageCarte({ user, teams, recs, presence, pointer, onDemande }) {
  const heure = useHorloge(1000);
  const [occupe, setOccupe] = useState(false);

  if (!heure) return null;

  const today = iso(heure);
  const ligne = analyser(recs, [user], teams, iso(lundi(heure)), today, heure).lignes[0];
  const jour = ligne.jours.find((j) => j.rec.date === today);
  const etat = presence(user.id, today);
  const contrat = (Number(user.duree) || 35) * 60;
  const ouvertes = recs.filter((r) => r.userId === user.id && !r.depart && r.date < today);

  async function agir(action) {
    setOccupe(true);
    await pointer(action);
    setOccupe(false);
  }

  let action;
  if (!etat || !etat.arrivee) {
    action = (
      <button type="button" className="btn primary punch" onClick={() => agir('arrivee')} disabled={occupe}>
        Pointer mon arrivée
      </button>
    );
  } else if (etat.depart) {
    action = <p className="punch-done">Journée terminée à {etat.depart}</p>;
  } else if (etat.pauseDepuis) {
    action = (
      <button type="button" className="btn primary punch" onClick={() => agir('reprise')} disabled={occupe}>
        Reprendre après la pause
      </button>
    );
  } else {
    action = (
      <>
        <button type="button" className="btn primary punch" onClick={() => agir('sortie')} disabled={occupe}>
          Pointer ma sortie
        </button>
        <button type="button" className="btn" onClick={() => agir('pause')} disabled={occupe}>
          Prendre une pause
        </button>
      </>
    );
  }

  return (
    <>
      {ouvertes.map((r) => (
        <div className="notice" key={r.id} role="alert">
          <p>
            <b>Votre départ du {jourCourt(r.date)} n&apos;a pas été pointé.</b>
          </p>
          <button type="button" className="btn" onClick={() => onDemande(r.date)}>
            Demander une correction
          </button>
        </div>
      ))}

      <section className="card clock-card" aria-label="Pointage du jour">
        <small>Heure actuelle</small>
        <div className="big-time">
          {pad(heure.getHours())}:{pad(heure.getMinutes())}:{pad(heure.getSeconds())}
        </div>
        <small className="date-num">{heure.toLocaleDateString('fr-FR')}</small>
        <div className="actions center">{action}</div>
        {etat?.pauseDepuis && <small>En pause depuis {etat.pauseDepuis}</small>}

        <div className="kpis">
          <div>
            <small>Aujourd&apos;hui</small>
            <b>{jour ? duree(jour.travaille) : '0h00'}</b>
            {etat?.arrivee && <span className="muted">arrivée à {etat.arrivee}</span>}
          </div>
          <div>
            <small>Cette semaine</small>
            <b>
              {duree(ligne.total)} <span className="muted">/ {duree(contrat)}</span>
            </b>
          </div>
          <div>
            <small>Écart au contrat</small>
            <b className={ligne.heuresSup > 0 ? 'warn' : ''}>{ecart(ligne.heuresSup)}</b>
          </div>
        </div>
      </section>
    </>
  );
}
