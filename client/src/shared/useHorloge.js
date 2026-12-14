import { useSyncExternalStore } from 'react';

const horloges = new Map();

function creerHorloge(periode) {
  const etat = { valeur: null, abonnes: new Set(), minuterie: null };
  const prevenir = () => etat.abonnes.forEach((f) => f());
  return {
    abonner(abonne) {
      etat.abonnes.add(abonne);
      if (!etat.minuterie) {
        etat.valeur = new Date();
        etat.minuterie = setInterval(() => {
          etat.valeur = new Date();
          prevenir();
        }, periode);
        queueMicrotask(prevenir);
      }
      return () => {
        etat.abonnes.delete(abonne);
        if (!etat.abonnes.size) {
          clearInterval(etat.minuterie);
          etat.minuterie = null;
        }
      };
    },
    lire: () => etat.valeur,
  };
}

function horloge(periode) {
  if (!horloges.has(periode)) horloges.set(periode, creerHorloge(periode));
  return horloges.get(periode);
}

const surServeur = () => null;

export function useHorloge(periode = 30000) {
  const h = horloge(periode);
  return useSyncExternalStore(h.abonner, h.lire, surServeur);
}
