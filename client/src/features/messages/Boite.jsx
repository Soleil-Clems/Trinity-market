import { useEffect, useState, useSyncExternalStore } from 'react';
import { iso, jourCourt } from '@/features/clock/temps';
import { useMessages } from './useMessages';

const REQUETE_LARGE = '(min-width: 801px)';
const initialesDe = (nom) =>
  nom
    .split(/\s+/)
    .map((m) => m[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

function useEcranLarge() {
  return useSyncExternalStore(
    (abonne) => {
      const requete = window.matchMedia(REQUETE_LARGE);
      requete.addEventListener('change', abonne);
      return () => requete.removeEventListener('change', abonne);
    },
    () => window.matchMedia(REQUETE_LARGE).matches,
    () => true,
  );
}

function quand(m) {
  if (m.jours === 0) return m.heure;
  if (m.jours === 1) return 'Hier';
  return jourCourt(iso(m.date))
    .split(' ')
    .map((x, i) => (i === 0 ? x.charAt(0).toUpperCase() + x.slice(1) : x))
    .join(' ');
}

export default function Boite() {
  const { messages, ready, nonLus, marquerLu, marquerNonLu, toutLire, archiver } = useMessages();
  const large = useEcranLarge();
  const [filtre, setFiltre] = useState('tous');
  const [ouvert, setOuvert] = useState(undefined);
  const [mobileLecture, setMobileLecture] = useState(false);

  const courantId = ouvert === undefined ? (large ? messages[0]?.id : null) : ouvert;
  const courant = messages.find((m) => m.id === courantId);
  const automatique = ouvert === undefined && courant && !courant.lu ? courant.id : null;

  useEffect(() => {
    if (automatique) marquerLu(automatique);
  }, [automatique, marquerLu]);

  const liste = filtre === 'nonlus' ? messages.filter((m) => !m.lu) : messages;

  function ouvrir(m) {
    setOuvert(m.id);
    setMobileLecture(true);
    marquerLu(m.id);
  }

  function fermer(action) {
    action(courant.id);
    setOuvert(null);
    setMobileLecture(false);
  }

  if (!ready) return <p className="app-loading">Chargement des messages…</p>;

  return (
    <div className={`card inbox${mobileLecture ? ' reading' : ''}`}>
      <div className="inbox-list">
        <div className="inbox-tools">
          <div className="tabs">
            <button type="button" aria-pressed={filtre === 'tous'} onClick={() => setFiltre('tous')}>
              Tous ({messages.length})
            </button>
            <button type="button" aria-pressed={filtre === 'nonlus'} onClick={() => setFiltre('nonlus')}>
              Non lus ({nonLus})
            </button>
          </div>
          {nonLus > 0 && (
            <button type="button" className="link" onClick={toutLire}>
              Tout marquer comme lu
            </button>
          )}
        </div>
        <ul aria-label="Messages">
          {liste.map((m) => (
            <li key={m.id}>
              <button
                type="button"
                className={`inbox-item${m.lu ? '' : ' unread'}${courantId === m.id ? ' on' : ''}`}
                aria-current={courantId === m.id ? 'true' : undefined}
                onClick={() => ouvrir(m)}
              >
                <span className={`avatar${m.systeme ? ' sys' : ''}`} aria-hidden="true">
                  {m.systeme ? 'TM' : initialesDe(m.de)}
                </span>
                <span className="inbox-meta">
                  <span className="inbox-top">
                    <b>
                      {!m.lu && <span className="sr-only">Non lu : </span>}
                      {m.de}
                    </b>
                    <small>{quand(m)}</small>
                  </span>
                  <span className="inbox-subject">{m.sujet}</span>
                  <small className="inbox-preview">{m.corps.join(' ').replace(/\n/g, ' ')}</small>
                </span>
              </button>
            </li>
          ))}
          {!liste.length && (
            <li className="empty inbox-empty">{filtre === 'nonlus' ? 'Tout est lu.' : 'Aucun message.'}</li>
          )}
        </ul>
      </div>

      <article className="inbox-read" aria-live="polite">
        {courant ? (
          <>
            <button type="button" className="link inbox-back" onClick={() => setMobileLecture(false)}>
              Retour aux messages
            </button>
            <header className="inbox-read-head">
              <h2 className="flush">{courant.sujet}</h2>
              <div className="person">
                <span className={`avatar${courant.systeme ? ' sys' : ''}`} aria-hidden="true">
                  {courant.systeme ? 'TM' : initialesDe(courant.de)}
                </span>
                <span>
                  <b>{courant.de}</b>
                  <small>
                    {courant.role} ·{' '}
                    {courant.jours === 0 ? `aujourd'hui à ${courant.heure}` : `${quand(courant)} à ${courant.heure}`}
                  </small>
                </span>
              </div>
            </header>
            <div className="inbox-body">
              {courant.corps.map((para, i) => (
                <p key={i}>{para.split('\n').map((ligne, k) => (k ? [<br key={k} />, ligne] : ligne))}</p>
              ))}
            </div>
            <div className="actions">
              <button type="button" className="btn" onClick={() => fermer(marquerNonLu)}>
                Marquer comme non lu
              </button>
              <button type="button" className="btn" onClick={() => fermer(archiver)}>
                Archiver
              </button>
            </div>
          </>
        ) : (
          <p className="muted inbox-placeholder">Choisissez un message pour le lire.</p>
        )}
      </article>
    </div>
  );
}
