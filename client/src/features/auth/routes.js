export const PUBLIQUES = [
  '/',
  '/login',
  '/mot-de-passe-oublie',
  '/reinitialiser',
  '/reset-password',
  '/activer',
  '/activate',
  '/connexion-microsoft',
  '/404',
  '/403',
  '/design-system',
];

const ENCADREMENT = ['MANAGER', 'ADMIN'];

export const ACCES = [
  { prefixe: '/employe', roles: ['EMPLOYEE'] },
  { prefixe: '/dashboard', roles: ENCADREMENT },
  { prefixe: '/supervision', roles: ENCADREMENT },
  { prefixe: '/corrections', roles: ENCADREMENT },
  { prefixe: '/conges', roles: ENCADREMENT },
  { prefixe: '/equipes', roles: ENCADREMENT },
  { prefixe: '/messages', roles: ENCADREMENT },
  { prefixe: '/pointage', roles: ENCADREMENT },
  { prefixe: '/temps', roles: ENCADREMENT },
  { prefixe: '/collaborateur', roles: ENCADREMENT },
];

const ACCUEIL = { EMPLOYEE: '/employe', MANAGER: '/supervision', ADMIN: '/dashboard' };

const sansSlashFinal = (chemin) => (chemin.length > 1 ? chemin.replace(/\/+$/, '') : chemin);

export function estPublique(chemin) {
  return PUBLIQUES.includes(sansSlashFinal(chemin.split('?')[0]));
}

export function rolesAutorises(chemin) {
  const p = sansSlashFinal(chemin.split('?')[0]);
  const regle = ACCES.find((r) => p === r.prefixe || p.startsWith(`${r.prefixe}/`));
  return regle ? regle.roles : null;
}

export function peutAcceder(role, chemin) {
  if (estPublique(chemin)) return true;
  const roles = rolesAutorises(chemin);
  return Boolean(role) && (!roles || roles.includes(role));
}

export function accueil(role) {
  return ACCUEIL[role] || '/';
}

export function destinationApresConnexion(role, suivant) {
  if (
    typeof suivant === 'string' &&
    suivant.startsWith('/') &&
    !suivant.startsWith('//') &&
    !estPublique(suivant) &&
    peutAcceder(role, suivant)
  ) {
    return suivant;
  }
  return accueil(role);
}

export const peut = {
  creerEquipe: (role) => role === 'ADMIN',
  creerCollaborateur: (role) => role === 'ADMIN' || role === 'MANAGER',
  changerRole: (role) => role === 'ADMIN',
  exporterPaie: (role) => role === 'ADMIN',
};
