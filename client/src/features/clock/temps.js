export const SEUIL_HEURES_SUP = 8 * 60;
export const SEUIL_PONCTUALITE = 90;
export const TOLERANCE_RETARD = 5;
const MAX_JOUR = 10 * 60;
const MAX_SEMAINE = 48 * 60;
const REPOS_MIN = 11 * 60;
const SANS_PAUSE_MAX = 6 * 60;

const JOURS_COURTS = ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'];

export const pad = (n) => String(n).padStart(2, '0');
export const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromIso = (s) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const toMin = (hhmm) => {
  if (!hhmm) return null;
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};
export const toHHMM = (min) => `${pad(Math.floor(min / 60) % 24)}:${pad(min % 60)}`;
export const pauseEnMin = (txt) => {
  const m = /(\d+)h(\d+)/.exec(txt || '');
  return m ? Number(m[1]) * 60 + Number(m[2]) : 60;
};
export const duree = (min) => {
  if (min == null) return '-';
  const sign = min < 0 ? '-' : '';
  const a = Math.abs(Math.round(min));
  return `${sign}${Math.floor(a / 60)}h${pad(a % 60)}`;
};
export const ecart = (min) => (min > 0 ? `+${duree(min)}` : duree(min));
export const addDays = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
export const lundi = (d) => {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  return addDays(x, -((x.getDay() + 6) % 7));
};
export const jourCourt = (s) => {
  const d = fromIso(s);
  return `${JOURS_COURTS[(d.getDay() + 6) % 7]} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
};
const minutesNow = (now) => now.getHours() * 60 + now.getMinutes();
const joursEntre = (a, b) => Math.round((fromIso(b) - fromIso(a)) / 86400000);

export const TYPES_CONGE = {
  cp: 'Congé payé',
  rtt: 'RTT',
  maladie: 'Arrêt maladie',
  sans_solde: 'Sans solde',
};

export function congeDu(conges, userId, date) {
  return conges.find((c) => c.userId === userId && c.du <= date && c.au >= date) || null;
}

export function travaille(rec, now) {
  const a = toMin(rec.arrivee);
  if (a == null) return null;
  let d = toMin(rec.depart);
  if (d == null) {
    if (rec.date !== iso(now)) return null;
    d = rec.pauseDepuis ? toMin(rec.pauseDepuis) : minutesNow(now);
  }
  return Math.max(0, d - a - (rec.pause || 0));
}

export function controles(rec, precedent, now) {
  const out = [];
  const t = travaille(rec, now);
  if (!rec.depart && rec.date < iso(now)) out.push({ code: 'ouverte', label: 'Session restée ouverte', info: true });
  if (t != null && t > MAX_JOUR) out.push({ code: '10h', label: `${duree(t)} travaillées, maximum 10 h` });
  if (rec.depart && (rec.pause || 0) < 20 && t > SANS_PAUSE_MAX)
    out.push({ code: 'pause', label: 'Plus de 6 h sans pause de 20 min' });
  if (precedent && precedent.depart && rec.arrivee) {
    const repos = joursEntre(precedent.date, rec.date) * 1440 + toMin(rec.arrivee) - toMin(precedent.depart);
    if (repos < REPOS_MIN) out.push({ code: 'repos', label: `Repos de ${duree(repos)}, minimum 11 h` });
  }
  return out;
}

export function enRetard(rec, user) {
  const prevu = toMin(user.debut);
  return prevu != null && toMin(rec.arrivee) > prevu + TOLERANCE_RETARD;
}

export function analyser(recs, users, teams, from, to, now) {
  const equipeDe = new Map(teams.map((t) => [t.id, t]));
  const parUser = new Map();
  recs.forEach((r) => {
    if (!parUser.has(r.userId)) parUser.set(r.userId, []);
    parUser.get(r.userId).push(r);
  });

  const lignes = users.map((u) => {
    const tous = parUser.get(u.id) || [];
    const contratJour = (Number(u.duree) || 35) * 12;
    const creneaux = equipeDe.get(u.equipe)?.creneaux;
    const jours = [];
    tous.forEach((r, i) => {
      if (r.date < from || r.date > to) return;
      const t = travaille(r, now);
      jours.push({
        rec: r,
        travaille: t,
        alertes: controles(r, tous[i - 1], now),
        retard: creneaux ? enRetard(r, u) : false,
        ecart: t == null ? 0 : t - contratJour,
      });
    });

    const semaines = new Map();
    jours.forEach((j) => {
      const cle = iso(lundi(fromIso(j.rec.date)));
      semaines.set(cle, (semaines.get(cle) || 0) + (j.travaille || 0));
    });
    const totalSemaines = [...semaines.values()];
    const heuresSup = jours.reduce((acc, j) => acc + j.ecart, 0);
    const supParSemaine = [...semaines.entries()].map(([cle, total]) => {
      const nb = jours.filter((j) => iso(lundi(fromIso(j.rec.date))) === cle).length;
      return Math.max(0, total - nb * contratJour);
    });
    const alertesSemaine = totalSemaines
      .filter((t) => t > MAX_SEMAINE)
      .map(() => ({ code: '48h', label: 'Plus de 48 h dans la semaine' }));
    const total = jours.reduce((acc, j) => acc + (j.travaille || 0), 0);
    const infractions = jours.filter((j) => j.alertes.some((a) => !a.info)).length;

    return {
      user: u,
      jours,
      total,
      moyJour: jours.length ? total / jours.length : 0,
      moySemaine: semaines.size ? total / semaines.size : 0,
      heuresSup,
      supMax: Math.max(0, ...supParSemaine),
      aHeure: creneaux ? jours.filter((j) => !j.retard).length : null,
      attendus: creneaux ? jours.length : null,
      joursConformes: jours.length - infractions,
      alertesSemaine,
    };
  });

  const somme = (f) => lignes.reduce((acc, l) => acc + (f(l) || 0), 0);
  const joursTravailles = somme((l) => l.jours.length);
  const attendus = somme((l) => l.attendus);
  const nbSemaines = Math.max(1, Math.round((joursEntre(from, to) + 1) / 7));
  return {
    lignes,
    total: somme((l) => l.total),
    moyJour: joursTravailles ? somme((l) => l.total) / joursTravailles : 0,
    moySemaine: lignes.length ? somme((l) => l.total) / lignes.length / nbSemaines : 0,
    heuresSup: somme((l) => Math.max(0, l.heuresSup)),
    auDela: lignes.filter((l) => l.supMax > SEUIL_HEURES_SUP).length,
    ponctualite: attendus ? Math.round((somme((l) => l.aHeure) / attendus) * 100) : null,
    aHeure: somme((l) => l.aHeure),
    attendus,
    conformite: joursTravailles ? Math.round((somme((l) => l.joursConformes) / joursTravailles) * 100) : 100,
    infractions: somme((l) => l.jours.filter((j) => j.alertes.some((a) => !a.info)).length + l.alertesSemaine.length),
  };
}

export function alertes(analyse) {
  const out = [];
  analyse.lignes.forEach((l) => {
    l.jours.forEach((j) => j.alertes.forEach((a) => out.push({ user: l.user, date: j.rec.date, ...a })));
    l.alertesSemaine.forEach((a) => out.push({ user: l.user, date: null, ...a }));
    if (l.supMax > SEUIL_HEURES_SUP)
      out.push({
        user: l.user,
        date: null,
        code: 'sup',
        label: `${duree(l.supMax)} d'heures sup sur une semaine, seuil 8 h`,
      });
  });
  return out.sort((a, b) => (a.info === b.info ? (b.date || '').localeCompare(a.date || '') : a.info ? 1 : -1));
}

export function periode(cle, now) {
  const debutSemaine = lundi(now);
  const today = iso(now);
  if (cle === 'precedente') return { from: iso(addDays(debutSemaine, -7)), to: iso(addDays(debutSemaine, -1)) };
  if (cle === 'quatre') return { from: iso(addDays(debutSemaine, -21)), to: today };
  return { from: iso(debutSemaine), to: today };
}

export const PERIODES = [
  { id: 'semaine', label: 'Cette semaine' },
  { id: 'precedente', label: 'Semaine dernière' },
  { id: 'quatre', label: '4 dernières semaines' },
];

export const TYPE_DEPUIS_API = {
  PAID_LEAVE: 'cp',
  RTT: 'rtt',
  SICK_LEAVE: 'maladie',
  UNPAID: 'sans_solde',
  OTHER: 'sans_solde',
};
export const TYPE_VERS_API = { cp: 'PAID_LEAVE', rtt: 'RTT', maladie: 'SICK_LEAVE', sans_solde: 'UNPAID' };

export const heureLocale = (instant) => {
  const d = new Date(instant);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
export const dateLocale = (instant) => iso(new Date(instant));
export const horodatage = (date, hhmm) => new Date(`${date}T${hhmm}:00`).toISOString();

export function sessionsVersJours(sessions) {
  const groupes = new Map();
  [...sessions]
    .sort((a, b) => a.clockIn.localeCompare(b.clockIn))
    .forEach((s) => {
      const date = dateLocale(s.clockIn);
      const cle = `${s.userId}|${date}`;
      if (!groupes.has(cle)) groupes.set(cle, { id: cle, userId: s.userId, date, sessions: [] });
      groupes.get(cle).sessions.push(s);
    });
  return [...groupes.values()]
    .map((g) => {
      const premiere = g.sessions[0];
      const derniere = g.sessions[g.sessions.length - 1];
      let pause = 0;
      for (let i = 1; i < g.sessions.length; i += 1) {
        const precedente = g.sessions[i - 1];
        if (precedente.clockOut)
          pause += Math.max(0, Math.round((new Date(g.sessions[i].clockIn) - new Date(precedente.clockOut)) / 60000));
      }
      const enPause = Boolean(derniere.clockOut) && derniere.endReason === 'BREAK';
      return {
        id: g.id,
        userId: g.userId,
        date: g.date,
        arrivee: heureLocale(premiere.clockIn),
        depart: derniere.clockOut && !enPause ? heureLocale(derniere.clockOut) : null,
        pause,
        pauseDepuis: enPause ? heureLocale(derniere.clockOut) : null,
        corrige: g.sessions.some((s) => s.corrected),
        sessions: g.sessions,
      };
    })
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}
