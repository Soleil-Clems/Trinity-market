import { jourCourt } from './temps';

const STATUTS = { attente: 'En attente', acceptee: 'Appliquée', refusee: 'Refusée' };

export default function MesDemandes({ demandes }) {
  return (
    <ul className="my-requests">
      {demandes.map((d) => (
        <li key={d.id}>
          <span>
            <b>{jourCourt(d.date)}</b>
            <small>
              {d.arrivee} - {d.depart} · « {d.motif} »
            </small>
          </span>
          <span className={`req-status ${d.statut}`}>
            {STATUTS[d.statut]}
            {d.decision && <small>{d.decision}</small>}
          </span>
        </li>
      ))}
      {!demandes.length && <li className="muted">Aucune demande. Contestez une heure ici plutôt que par mail.</li>}
    </ul>
  );
}
