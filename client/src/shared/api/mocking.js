import { useSyncExternalStore } from 'react';

const REGLAGE = process.env.NEXT_PUBLIC_API_MOCKING;

export const MOCKS_COMPLETS = REGLAGE === 'on';
export const MOCKS_ACTIFS = MOCKS_COMPLETS || (process.env.NODE_ENV === 'development' && REGLAGE !== 'off');

let pret = !MOCKS_ACTIFS;
let demarrage = null;
const abonnes = new Set();

function demarrer() {
  if (pret || demarrage || typeof window === 'undefined') return;
  demarrage = import('@/mocks/browser')
    .then((m) => m.demarrerMocks(MOCKS_COMPLETS))
    .catch(() => undefined)
    .then(() => {
      pret = true;
      abonnes.forEach((abonne) => abonne());
    });
}

function abonner(abonne) {
  abonnes.add(abonne);
  demarrer();
  return () => abonnes.delete(abonne);
}

export function useApiPrete() {
  return useSyncExternalStore(
    abonner,
    () => pret,
    () => !MOCKS_ACTIFS,
  );
}

export async function reinitialiserDemo() {
  const { reinitialiser } = await import('@/mocks/db');
  reinitialiser();
}
