import { JOURS } from '@/features/users/modele';
import { TYPES_CONGE, addDays, analyser, congeDu, duree, iso, jourCourt, lundi } from './temps';

export default function Semaine({ user, teams, recs, now, conges = [], decalage = 0, onCorriger }) {
  const debut = addDays(lundi(now), decalage * 7);
  const today = iso(now);
  const fin = iso(addDays(debut, 4));
  const ligne = analyser(recs, [user], teams, iso(debut), fin < today ? fin : today, now).lignes[0];
  const parDate = new Map(ligne.jours.map((j) => [j.rec.date, j]));
  const dates = [0, 1, 2, 3, 4].map((i) => iso(addDays(debut, i)));

  return (
    <ul className="wk">
      {dates.map((date, i) => {
        const j = parDate.get(date);
        const r = j?.rec;
        const futur = date > today;
        const auj = date === today;
        const alertes = j ? j.alertes.filter((a) => !a.info) : [];
        const [nom, jour] = jourCourt(date).split(' ');
        const tags = [];
        if (user.teletravail?.includes(JOURS[i]))
          tags.push(
            <span key="tt" className="tt">
              Télétravail
            </span>,
          );
        if (j?.retard)
          tags.push(
            <span key="late" className="late">
              Retard
            </span>,
          );
        alertes.forEach((a) =>
          tags.push(
            <span key={a.code} className="late">
              {a.label}
            </span>,
          ),
        );
        if (r?.corrige)
          tags.push(
            <span key="edit" className="edited">
              Corrigé par votre manager
            </span>,
          );

        const conge = congeDu(conges, user.id, date);
        let horaires;
        if (!r && conge) {
          horaires = <span className="wk-hours conge">{TYPES_CONGE[conge.type]}</span>;
        } else if (r) {
          horaires = (
            <span className="wk-hours">
              {r.arrivee} - {r.depart || (auj ? 'en cours' : <span className="missing">départ non pointé</span>)}
            </span>
          );
        } else if (futur) {
          horaires = (
            <span className="wk-hours soft">
              Prévu · {user.debut} - {user.fin}
            </span>
          );
        } else {
          horaires = <span className="wk-hours soft">{auj ? 'Pas encore pointé' : 'Aucun pointage'}</span>;
        }

        return (
          <li
            key={date}
            className={
              [auj && 'is-today', futur && 'is-future', conge && !r && 'is-off'].filter(Boolean).join(' ') || undefined
            }
          >
            <span className="wk-day">
              <b>{nom}</b>
              <small>{jour}</small>
            </span>
            <span className="wk-main">
              {horaires}
              {tags.length > 0 && <span className="wk-tags">{tags}</span>}
            </span>
            <b className="wk-total">{j && j.travaille != null ? duree(j.travaille) : ''}</b>
            <span className="wk-act">
              {onCorriger && !futur && r && (
                <button
                  type="button"
                  className="icon-contest"
                  onClick={() => onCorriger(date)}
                  aria-label={`Demander une correction pour le ${jourCourt(date)}`}
                  title="Contester cette heure auprès du manager"
                >
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M20.975 11.33a9 9 0 1 0 -5.717 9.06" />
                    <path d="M12 7v5l2 2" />
                    <path d="M19 22v.01" />
                    <path d="M19 19a2.003 2.003 0 0 0 .914 -3.782a1.98 1.98 0 0 0 -2.414 .483" />
                  </svg>
                </button>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
