import { displayName } from '@/features/users/modele';
import { jourCourt } from './temps';

const champ = (v, suffixe = '') => (v == null || v === '' ? 'non pointé' : `${v}${suffixe}`);

function Changement({ label, ajout, avant, apres, suffixe }) {
  if (ajout) {
    return (
      <span className="change">
        {label} {apres}
      </span>
    );
  }
  if (String(avant ?? '') === String(apres ?? '')) return null;
  return (
    <span className="change">
      {label} <s>{champ(avant, suffixe)}</s>
      <span aria-hidden="true"> → </span>
      <span className="sr-only"> devient </span>
      {champ(apres, suffixe)}
    </span>
  );
}

export default function JournalCorrections({ entrees, users, vide, avecNom }) {
  if (!entrees.length) return <p className="muted">{vide}</p>;
  const nom = (id) => {
    const u = users.find((x) => x.id === id);
    return u ? displayName(u) : id;
  };

  return (
    <ol className="journal">
      {entrees.map((e) => (
        <li key={e.id}>
          <div className="journal-top">
            <b>{avecNom ? `${nom(e.userId)}, ${jourCourt(e.date)}` : jourCourt(e.date)}</b>
            <small>
              {e.auteur}, le {new Date(e.le).toLocaleDateString('fr-FR')} à{' '}
              {new Date(e.le).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
            </small>
          </div>
          <div className="changes">
            {e.changements.map((c, i) => (
              <Changement key={i} label={c.label} ajout={c.ajout} avant={c.avant} apres={c.apres} />
            ))}
          </div>
          <p className="motif">« {e.motif} »</p>
        </li>
      ))}
    </ol>
  );
}
