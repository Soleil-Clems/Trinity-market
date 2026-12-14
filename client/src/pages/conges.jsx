import { useState } from 'react';
import Link from 'next/link';
import AppShell from '@/shared/layout/AppShell';
import { DateField, SelectField, useToast } from '@/shared/ui';
import { useHorloge } from '@/shared/useHorloge';
import { useTemps } from '@/features/clock/useTemps';
import { TYPES_CONGE, addDays, congeDu, fromIso, iso, pad } from '@/features/clock/temps';
import { useUsers } from '@/features/users/hooks';
import { useTeams } from '@/features/teams/hooks';
import { displayName } from '@/features/users/modele';

const MOIS = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
];
const INITIALES = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

function joursOuvres(du, au) {
  let n = 0;
  for (let d = fromIso(du); iso(d) <= au; d = addDays(d, 1)) if ((d.getDay() + 6) % 7 < 5) n += 1;
  return n;
}

const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
const dateLongue = (s) => fromIso(s).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
const jjmm = (s) => `${pad(fromIso(s).getDate())}/${pad(fromIso(s).getMonth() + 1)}`;

function plageMois(now, decalage) {
  if (!now) return undefined;
  const mois = new Date(now.getFullYear(), now.getMonth() + decalage, 1);
  const debut = iso(mois);
  const fin = iso(new Date(mois.getFullYear(), mois.getMonth() + 1, 0));
  const today = iso(now);
  return { from: debut < today ? debut : today, to: fin > today ? fin : today };
}

export default function Conges() {
  const horloge = useHorloge(60000);
  const [decalage, setDecalage] = useState(0);
  const { users, ready: usersPrets } = useUsers();
  const { teams } = useTeams();
  const { now, ready, conges, ajouterConge, supprimerConge } = useTemps({ absences: plageMois(horloge, decalage) });
  const { notifier } = useToast();
  const [equipe, setEquipe] = useState('');
  const [selection, setSelection] = useState(null);
  const [form, setForm] = useState(null);
  const [erreur, setErreur] = useState('');
  const [envoi, setEnvoi] = useState(false);

  if (!ready || !usersPrets) {
    return (
      <AppShell titre="Congés">
        <h1 className="sr-only">Congés</h1>
        <p className="app-loading" role="status">
          Chargement…
        </p>
      </AppShell>
    );
  }

  const today = iso(now);
  const mois = new Date(now.getFullYear(), now.getMonth() + decalage, 1);
  const nbJours = new Date(mois.getFullYear(), mois.getMonth() + 1, 0).getDate();
  const jours = Array.from({ length: nbJours }, (_, i) => iso(new Date(mois.getFullYear(), mois.getMonth(), i + 1)));
  const debutMois = jours[0];
  const finMois = jours[nbJours - 1];

  const membresDe = (t) => users.filter((u) => t.membres.includes(u.id));
  const groupes = teams
    .filter((t) => !equipe || t.id === equipe)
    .map((t) => ({ equipe: t, membres: membresDe(t) }))
    .filter((g) => g.membres.length);
  const nom = (id) => {
    const u = users.find((x) => x.id === id);
    return u ? displayName(u) : id;
  };
  const absentsAujourdhui = users.filter((u) => congeDu(conges, u.id, today));
  const congesDuMois = conges.filter((c) => c.au >= debutMois && c.du <= finMois);
  const joursPoses = congesDuMois.reduce(
    (acc, c) => acc + joursOuvres(c.du < debutMois ? debutMois : c.du, c.au > finMois ? finMois : c.au),
    0,
  );
  const choisi = selection ? conges.find((c) => c.id === selection) : null;

  async function enregistrer(e) {
    e.preventDefault();
    if (!form.userId) return setErreur('Choisissez un collaborateur.');
    if (!form.du || !form.au) return setErreur('Indiquez les deux dates.');
    if (form.au < form.du) return setErreur('La date de fin doit être après la date de début.');
    const chevauche = conges.find((c) => c.userId === form.userId && c.du <= form.au && c.au >= form.du);
    if (chevauche)
      return setErreur(`${nom(form.userId)} a déjà un congé du ${jjmm(chevauche.du)} au ${jjmm(chevauche.au)}.`);
    setErreur('');
    setEnvoi(true);
    const ok = await ajouterConge({ userId: form.userId, type: form.type, du: form.du, au: form.au });
    setEnvoi(false);
    if (ok) {
      notifier(`Congé de ${nom(form.userId)} enregistré.`);
      setForm(null);
    }
    return undefined;
  }

  async function supprimer(id) {
    const ok = await supprimerConge(id);
    if (ok) {
      setSelection(null);
      notifier('Congé supprimé.');
    }
  }

  return (
    <AppShell titre="Congés">
      <header className="head">
        <div>
          <h1>Congés</h1>
          <p className="sub">
            {absentsAujourdhui.length
              ? `Aujourd'hui, ${pluriel(absentsAujourdhui.length, 'personne')} en congé : ${absentsAujourdhui.map(displayName).join(', ')}.`
              : "Personne n'est en congé aujourd'hui."}
          </p>
        </div>
        <button
          type="button"
          className="btn primary"
          onClick={() => {
            setErreur('');
            setForm({ userId: '', type: 'cp', du: today, au: today });
          }}
        >
          Ajouter un congé
        </button>
      </header>

      {form && (
        <form className="card pad lv-form" onSubmit={enregistrer} noValidate>
          <h2 className="flush">Nouveau congé</h2>
          <div className="lv-grid">
            <SelectField
              label="Collaborateur"
              value={form.userId}
              onChange={(e) => setForm({ ...form, userId: e.target.value })}
            >
              <option value="">Choisir</option>
              {teams.map((t) => (
                <optgroup key={t.id} label={t.nom}>
                  {membresDe(t).map((u) => (
                    <option key={u.id} value={u.id}>
                      {displayName(u)}
                    </option>
                  ))}
                </optgroup>
              ))}
            </SelectField>
            <DateField
              label="Du"
              value={form.du}
              onChange={(e) =>
                setForm({ ...form, du: e.target.value, au: form.au < e.target.value ? e.target.value : form.au })
              }
            />
            <DateField
              label="Au"
              value={form.au}
              min={form.du}
              onChange={(e) => setForm({ ...form, au: e.target.value })}
            />
          </div>
          <fieldset className="nt-group">
            <legend>Type</legend>
            <div className="nt-chips">
              {Object.entries(TYPES_CONGE).map(([k, v]) => (
                <button
                  type="button"
                  key={k}
                  className={`lv-chip t-${k}`}
                  aria-pressed={form.type === k}
                  onClick={() => setForm({ ...form, type: k })}
                >
                  {v}
                </button>
              ))}
            </div>
          </fieldset>
          {form.du && form.au && form.au >= form.du && (
            <p className="muted">
              {pluriel(joursOuvres(form.du, form.au), 'jour')} ouvré{joursOuvres(form.du, form.au) > 1 ? 's' : ''}{' '}
              décompté{joursOuvres(form.du, form.au) > 1 ? 's' : ''}.
            </p>
          )}
          {erreur && (
            <p className="error" role="alert">
              {erreur}
            </p>
          )}
          <div className="actions">
            <button type="button" className="btn" onClick={() => setForm(null)}>
              Annuler
            </button>
            <button type="submit" className="btn primary" disabled={envoi} aria-busy={envoi || undefined}>
              Enregistrer le congé
            </button>
          </div>
        </form>
      )}

      <div className="lv-toolbar">
        <div className="lv-month">
          <button type="button" className="btn" onClick={() => setDecalage(decalage - 1)} aria-label="Mois précédent">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m15 18-6-6 6-6" />
            </svg>
          </button>
          <b aria-live="polite">
            {MOIS[mois.getMonth()]} {mois.getFullYear()}
          </b>
          <button type="button" className="btn" onClick={() => setDecalage(decalage + 1)} aria-label="Mois suivant">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m9 18 6-6-6-6" />
            </svg>
          </button>
          {decalage !== 0 && (
            <button type="button" className="link" onClick={() => setDecalage(0)}>
              Aujourd&apos;hui
            </button>
          )}
        </div>
        <SelectField label="Équipe" value={equipe} onChange={(e) => setEquipe(e.target.value)}>
          <option value="">Toutes les équipes</option>
          {teams.map((t) => (
            <option key={t.id} value={t.id}>
              {t.nom}
            </option>
          ))}
        </SelectField>
        <span className="muted lv-count">
          {pluriel(joursPoses, 'jour')} posé{joursPoses > 1 ? 's' : ''} ce mois-ci
        </span>
      </div>

      {choisi && (
        <div className="card lv-detail" role="status">
          <span className={`lv-dot t-${choisi.type}`} aria-hidden="true" />
          <div>
            <b>
              {nom(choisi.userId)} · {TYPES_CONGE[choisi.type]}
            </b>
            <small>
              Du {dateLongue(choisi.du)} au {dateLongue(choisi.au)},{' '}
              {pluriel(joursOuvres(choisi.du, choisi.au), 'jour')} ouvré
              {joursOuvres(choisi.du, choisi.au) > 1 ? 's' : ''}
            </small>
          </div>
          <Link className="link" href={`/temps?id=${choisi.userId}`}>
            Voir ses heures
          </Link>
          <button type="button" className="btn" onClick={() => supprimer(choisi.id)}>
            Supprimer
          </button>
          <button type="button" className="icon-btn-plain" onClick={() => setSelection(null)} aria-label="Fermer">
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          </button>
        </div>
      )}

      <section
        className="card lv-cal-wrap"
        aria-label={`Calendrier des congés, ${MOIS[mois.getMonth()]} ${mois.getFullYear()}`}
      >
        <div className="lv-cal" style={{ '--jours': nbJours }}>
          <div className="lv-row lv-head" aria-hidden="true">
            <span className="lv-name" />
            {jours.map((d) => {
              const date = fromIso(d);
              const wd = (date.getDay() + 6) % 7;
              return (
                <span key={d} className={`lv-day${wd > 4 ? ' we' : ''}${d === today ? ' today' : ''}`}>
                  <small>{INITIALES[wd]}</small>
                  <b>{date.getDate()}</b>
                </span>
              );
            })}
          </div>

          {groupes.map((g) => (
            <div key={g.equipe.id} className="lv-group">
              <div className="lv-team">{g.equipe.nom}</div>
              {g.membres.map((u) => {
                const siens = congesDuMois.filter((c) => c.userId === u.id);
                return (
                  <div key={u.id} className="lv-row">
                    <span className="lv-name">{displayName(u)}</span>
                    {jours.map((d, i) => {
                      const wd = (fromIso(d).getDay() + 6) % 7;
                      return (
                        <span
                          key={d}
                          className={`lv-cell${wd > 4 ? ' we' : ''}${d === today ? ' today' : ''}`}
                          style={{ gridColumn: i + 2 }}
                        />
                      );
                    })}
                    {siens.map((c) => {
                      const debut = c.du < debutMois ? 0 : jours.indexOf(c.du);
                      const fin = c.au > finMois ? nbJours - 1 : jours.indexOf(c.au);
                      return (
                        <button
                          type="button"
                          key={c.id}
                          className={`lv-bar t-${c.type}${selection === c.id ? ' on' : ''}${c.du < debutMois ? ' cut-start' : ''}${c.au > finMois ? ' cut-end' : ''}`}
                          style={{ gridColumn: `${debut + 2} / ${fin + 3}` }}
                          onClick={() => setSelection(c.id)}
                          title={`${TYPES_CONGE[c.type]}, ${displayName(u)}`}
                          aria-label={`${displayName(u)}, ${TYPES_CONGE[c.type]} du ${dateLongue(c.du)} au ${dateLongue(c.au)}`}
                        >
                          <span>{fin - debut >= 1 ? TYPES_CONGE[c.type] : ''}</span>
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </section>

      <div className="lv-legend" aria-hidden="true">
        {Object.entries(TYPES_CONGE).map(([k, v]) => (
          <span key={k}>
            <i className={`lv-dot t-${k}`} />
            {v}
          </span>
        ))}
        <span>
          <i className="lv-dot we-dot" />
          Week-end
        </span>
      </div>
    </AppShell>
  );
}
