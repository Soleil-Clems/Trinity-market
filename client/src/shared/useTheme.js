import { useSyncExternalStore } from 'react';

const CLE = 'tm-theme';
const SOMBRE = '(prefers-color-scheme: dark)';
const abonnes = new Set();

const choix = () => document.documentElement.getAttribute('data-theme') || 'systeme';
const effectif = () => {
  const c = choix();
  if (c !== 'systeme') return c;
  return window.matchMedia(SOMBRE).matches ? 'dark' : 'light';
};

function abonner(f) {
  abonnes.add(f);
  const media = window.matchMedia(SOMBRE);
  media.addEventListener('change', f);
  return () => {
    abonnes.delete(f);
    media.removeEventListener('change', f);
  };
}

function poser(valeur) {
  if (valeur === 'systeme') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', valeur);
  abonnes.forEach((f) => f());
}

export function appliquerTheme(valeur) {
  const calme = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (document.startViewTransition && !calme) document.startViewTransition(() => poser(valeur));
  else poser(valeur);
  try {
    if (valeur === 'systeme') localStorage.removeItem(CLE);
    else localStorage.setItem(CLE, valeur);
  } catch {}
}

export function useTheme() {
  const theme = useSyncExternalStore(abonner, effectif, () => 'light');
  const choisi = useSyncExternalStore(abonner, choix, () => 'systeme');
  return {
    theme,
    choisi,
    appliquer: appliquerTheme,
    basculer: () => appliquerTheme(theme === 'dark' ? 'light' : 'dark'),
  };
}
