import { pad } from '@/features/clock/temps';

export const ROLE_LIBELLE = { ADMIN: 'Administrateur', MANAGER: 'Manager', EMPLOYEE: 'Employé' };
export const ROLE_API = { Administrateur: 'ADMIN', Manager: 'MANAGER', Employé: 'EMPLOYEE' };
export const ROLES = ['Administrateur', 'Manager', 'Employé'];
export const DEPARTEMENTS = ['Opérations', 'Service client', 'IT', 'Finance', 'RH'];
export const JOURS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
const JOURS_API = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
export const PAUSES = ['0h20', '0h30', '0h45', '1h00', '1h15', '1h30'];
export const DUREES = [
  { value: '35', label: '35h' },
  { value: '37.5', label: '37h30' },
  { value: '39', label: '39h (35h + 4h)' },
  { value: '40', label: '40h' },
];

export const pauseTexte = (min) => `${Math.floor(min / 60)}h${pad(min % 60)}`;
export const pauseMinutes = (texte) => {
  const m = /(\d+)h(\d+)/.exec(texte || '');
  return m ? Number(m[1]) * 60 + Number(m[2]) : 60;
};

export function displayName(u) {
  return `${u.prenom} ${u.nom}`.trim();
}

export function initials(u) {
  const parts = (u.prenom || '').split(/[-\s]+/).filter(Boolean);
  const last = (u.nom || '').trim().split(/\s+/).pop() || '';
  const letters = parts.length > 1 ? parts[0][0] + parts[1][0] : (parts[0] || '')[0] + (last[0] || '');
  return (letters || '?').toUpperCase();
}

export function equipeDepuisApi(t) {
  return {
    id: t.id,
    nom: t.name,
    departement: t.description || '',
    manager: t.managerId ?? null,
    managerNom: t.managerName ?? null,
    creneaux: t.trackPunctuality ?? false,
    membres: t.memberIds ?? [],
  };
}

export function equipeDepuisMe(t) {
  return {
    id: t.id,
    nom: t.name,
    departement: t.department || '',
    manager: null,
    managerNom: t.managerName,
    creneaux: Boolean(t.trackPunctuality),
    membres: [],
  };
}

export function userDepuisApi(u, equipes = []) {
  const motif = u.workPattern || {};
  const teamIds = u.teamIds || (u.teams || []).map((t) => t.id);
  const equipe = equipes.find((t) => teamIds.includes(t.id));
  return {
    id: u.id,
    matricule: u.employeeNumber || u.id,
    prenom: u.firstName,
    nom: u.lastName,
    email: u.email,
    telephone: u.phone || '',
    role: ROLE_LIBELLE[u.role] || u.role,
    roleApi: u.role,
    equipe: equipe?.id || teamIds[0] || '',
    equipes: teamIds,
    departement: equipe?.departement || '',
    debut: motif.startTime || '',
    fin: motif.endTime || '',
    pause: pauseTexte(motif.breakMinutes ?? 60),
    duree: String((u.contractMinutesPerWeek || 2100) / 60),
    teletravail: (motif.remoteDays || []).map((j) => JOURS[JOURS_API.indexOf(j)]).filter(Boolean),
    creeLe: u.createdAt || null,
  };
}

export function motifVersApi(f) {
  return {
    startTime: f.debut,
    endTime: f.fin,
    breakMinutes: pauseMinutes(f.pause),
    remoteDays: f.teletravail.map((j) => JOURS_API[JOURS.indexOf(j)]).filter(Boolean),
  };
}

export function userVersApi(f) {
  return {
    firstName: f.prenom.trim(),
    lastName: f.nom.trim(),
    email: f.email.trim(),
    phone: f.telephone?.trim() || null,
    role: ROLE_API[f.role] || 'EMPLOYEE',
    contractMinutesPerWeek: Math.round((Number(f.duree) || 35) * 60),
    teamIds: f.equipe ? [f.equipe] : [],
  };
}
