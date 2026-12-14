import { SEUIL_PONCTUALITE, duree } from '@/features/clock/temps';

export default function Kpis({ analyse, titre }) {
  const { heuresSup, auDela, ponctualite, aHeure, attendus, conformite, infractions } = analyse;
  const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;

  return (
    <section className="kpi-row" aria-label={titre}>
      <article className="card kpi">
        <span className="kpi-label">Heures sup vs contrat</span>
        <b className={auDela ? 'warn' : ''}>+{duree(heuresSup)}</b>
        <p>{auDela ? `${pluriel(auDela, 'dépassement')} de 8 h` : 'Aucun dépassement'}</p>
      </article>

      <article className="card kpi">
        <span className="kpi-label">Ponctualité sur créneau</span>
        <b className={ponctualite != null && ponctualite < SEUIL_PONCTUALITE ? 'bad' : 'good'}>
          {ponctualite == null ? '-' : `${ponctualite} %`}
        </b>
        <p>{attendus ? `${aHeure} / ${attendus} à l'heure` : 'Non suivie'}</p>
      </article>

      <article className="card kpi">
        <span className="kpi-label">Conformité légale</span>
        <b className={infractions ? 'bad' : 'good'}>{conformite} %</b>
        <p>{infractions ? pluriel(infractions, 'infraction') : 'Aucune infraction'}</p>
      </article>
    </section>
  );
}
