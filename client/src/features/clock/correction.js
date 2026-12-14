import { heureLocale, horodatage, toHHMM, toMin } from './temps';

const meme = (a, b) =>
  a == null || b == null ? a == null && b == null : new Date(a).getTime() === new Date(b).getTime();

export function planCorrection(rec, { arrivee, depart, pause }) {
  const sessions = rec.sessions || [];
  const a = toMin(arrivee);
  const d = depart ? toMin(depart) : null;
  const p = Math.max(0, Number(pause) || 0);
  const at = (m) => horodatage(rec.date, toHHMM(m));
  const fin = d == null ? null : at(d);
  const milieu = d == null ? null : a + Math.round((d - a - p) / 2);
  const ops = [];

  const patch = (session, champs) => {
    const corps = {};
    Object.entries(champs).forEach(([cle, valeur]) => {
      if (!meme(session[cle] ?? null, valeur)) corps[cle] = valeur;
    });
    if (Object.keys(corps).length) ops.push({ type: 'patch', id: session.id, corps });
  };
  const creer = (clockIn, clockOut) => ops.push({ type: 'create', corps: { clockIn, clockOut } });

  if (!sessions.length) {
    if (d != null && p > 0) {
      creer(at(a), at(milieu));
      creer(at(milieu + p), fin);
    } else creer(at(a), fin);
    return ops;
  }

  const premiere = sessions[0];
  const derniere = sessions[sessions.length - 1];

  if (sessions.length === 1) {
    if (d != null && p > 0) {
      patch(premiere, { clockIn: at(a), clockOut: at(milieu) });
      creer(at(milieu + p), fin);
    } else patch(premiere, { clockIn: at(a), clockOut: fin });
    return ops;
  }

  let debutPause = premiere.clockOut ? toMin(heureLocale(premiere.clockOut)) : null;
  if (debutPause == null || debutPause <= a || (d != null && debutPause + p >= d))
    debutPause = d != null ? milieu : a + 240;
  patch(premiere, { clockIn: at(a), clockOut: at(debutPause) });
  patch(derniere, { clockIn: at(debutPause + p), clockOut: fin });
  return ops;
}
