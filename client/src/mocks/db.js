import { absencesInitiales, equipesInitiales, messagesInitiaux, sessionsGenerees, utilisateursInitiaux } from './seed';

export const CLE_DB = 'tm-mock-db-v1';

let etat = null;

function stockage() {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

function initial(now) {
  return {
    creeLe: now.toISOString(),
    users: utilisateursInitiaux(),
    teams: equipesInitiales(),
    absences: absencesInitiales(now),
    messages: messagesInitiaux(now),
    demandes: [],
    journal: [],
    ajouts: [],
    modifs: {},
    refresh: null,
    echecs: {},
    oublis: [],
    compteur: 0,
  };
}

export function db() {
  if (!etat) {
    let brut = null;
    try {
      brut = stockage()?.getItem(CLE_DB) ?? null;
    } catch {}
    try {
      etat = brut ? JSON.parse(brut) : null;
    } catch {
      etat = null;
    }
    if (!etat) etat = initial(new Date());
  }
  return etat;
}

export function sauver() {
  try {
    stockage()?.setItem(CLE_DB, JSON.stringify(etat));
  } catch {}
}

export function reinitialiser() {
  etat = null;
  try {
    stockage()?.removeItem(CLE_DB);
  } catch {}
}

export function nouvelId(prefixe) {
  const d = db();
  d.compteur += 1;
  return `${prefixe}-${Date.now().toString(36)}-${d.compteur}`;
}

export function toutesLesSessions(now = new Date()) {
  const d = db();
  const generees = sessionsGenerees(d.users, now, d.absences).map((s) =>
    d.modifs[s.id] ? { ...s, ...d.modifs[s.id] } : s,
  );
  return [...generees, ...d.ajouts];
}

export function modifierSession(id, champs) {
  const d = db();
  const ajout = d.ajouts.find((s) => s.id === id);
  if (ajout) Object.assign(ajout, champs);
  else d.modifs[id] = { ...(d.modifs[id] || {}), ...champs };
}
