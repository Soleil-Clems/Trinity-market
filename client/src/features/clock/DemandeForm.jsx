import { useState } from 'react';
import { SelectField, TextField } from '@/shared/ui';
import { addDays, iso, jourCourt, toMin } from './temps';

function joursRecents(depuis, n) {
  const out = [];
  for (let d = depuis; out.length < n; d = addDays(d, -1)) {
    if ((d.getDay() + 6) % 7 < 5) out.push(iso(d));
  }
  return out;
}

export default function DemandeForm({ user, recs, date, demander, onClose, onSent }) {
  const initial = (d) => {
    const r = recs.find((x) => x.userId === user.id && x.date === d);
    const arrivee = r?.arrivee || user.debut;
    const depart = r?.depart || user.fin;
    return { date: d, arrivee, depart: toMin(depart) > toMin(arrivee) ? depart : '', motif: '' };
  };
  const [form, setForm] = useState(() => initial(date));
  const [jours] = useState(() => {
    const liste = joursRecents(new Date(), 10);
    return liste.includes(date) ? liste : [date, ...liste];
  });
  const [erreurs, setErreurs] = useState({});
  const [envoi, setEnvoi] = useState(false);

  async function envoyer(e) {
    e.preventDefault();
    const suivantes = {};
    if (form.motif.trim().length < 5)
      suivantes.motif = 'Expliquez votre demande en quelques mots. Votre manager le lira avant de valider.';
    if (!form.depart) suivantes.depart = 'Indiquez votre heure de départ réelle.';
    else if (toMin(form.depart) <= toMin(form.arrivee)) suivantes.depart = 'Le départ doit être après l’arrivée.';
    setErreurs(suivantes);
    if (Object.keys(suivantes).length) return;
    setEnvoi(true);
    const ok = await demander({
      userId: user.id,
      date: form.date,
      arrivee: form.arrivee,
      depart: form.depart,
      motif: form.motif.trim(),
    });
    setEnvoi(false);
    if (ok) onSent();
  }

  return (
    <form className="request-form" onSubmit={envoyer} noValidate>
      <SelectField label="Jour" value={form.date} onChange={(e) => setForm(initial(e.target.value))}>
        {jours.map((d) => (
          <option key={d} value={d}>
            {jourCourt(d)}
          </option>
        ))}
      </SelectField>
      <div className="grid">
        <TextField
          label="Arrivée réelle"
          type="time"
          required
          value={form.arrivee}
          onChange={(e) => setForm({ ...form, arrivee: e.target.value })}
        />
        <TextField
          label="Départ réel"
          type="time"
          required
          value={form.depart}
          erreur={erreurs.depart}
          onChange={(e) => setForm({ ...form, depart: e.target.value })}
        />
      </div>
      <TextField
        label="Motif"
        required
        value={form.motif}
        erreur={erreurs.motif}
        placeholder="Ex. : PC bloqué au démarrage, arrivée réelle 7 h 58"
        onChange={(e) => setForm({ ...form, motif: e.target.value })}
      />
      {Object.keys(erreurs).length > 0 && (
        <p className="sr-only" role="alert">
          {Object.values(erreurs).join(' ')}
        </p>
      )}
      <div className="actions">
        <button type="button" className="btn" onClick={onClose}>
          Annuler
        </button>
        <button type="submit" className="btn primary" disabled={envoi} aria-busy={envoi || undefined}>
          {envoi ? 'Envoi…' : 'Envoyer la demande'}
        </button>
      </div>
    </form>
  );
}
