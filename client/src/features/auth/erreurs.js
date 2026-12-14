import { ApiError } from '@/shared/api/client';

export function delaiTexte(secondes) {
  if (secondes >= 60) {
    const minutes = Math.ceil(secondes / 60);
    return `${minutes} minute${minutes > 1 ? 's' : ''}`;
  }
  return `${secondes} seconde${secondes > 1 ? 's' : ''}`;
}

export function messageErreur(e, contexte = 'connexion') {
  if (!(e instanceof ApiError)) return 'Le serveur ne répond pas. Vérifiez votre connexion puis réessayez.';
  if (e.status === 401 && contexte === 'connexion') return 'Email ou mot de passe incorrect.';
  if (e.status === 422) return e.fields.map((f) => f.message).join(' ') || 'Vérifiez les champs saisis.';
  if (e.status === 400) return 'Ce lien est expiré ou a déjà servi. Demandez-en un nouveau.';
  if (e.status === 403) return e.message;
  return e.message || 'Une erreur est survenue.';
}

const ERREURS_MICROSOFT = {
  microsoft_account_unknown:
    'Ce compte Microsoft n’est rattaché à aucun collaborateur. Demandez à votre manager de créer votre compte.',
  microsoft_cancelled: 'Connexion Microsoft annulée.',
  microsoft_unavailable: 'La connexion Microsoft est indisponible pour le moment. Réessayez plus tard.',
};

export function messageErreurMicrosoft(code) {
  if (typeof code !== 'string' || !code.startsWith('microsoft_')) return '';
  return ERREURS_MICROSOFT[code] || 'La connexion Microsoft a échoué. Réessayez.';
}
