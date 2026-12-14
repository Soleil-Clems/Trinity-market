import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(resolve(__dirname, '../styles/globals.css'), 'utf8');

function jetons(selecteur) {
  const debut = css.indexOf(`${selecteur} {`);
  const bloc = css.slice(debut, css.indexOf('}', debut));
  return Object.fromEntries([...bloc.matchAll(/(--[\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]));
}

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contraste(a, b) {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

const TEXTES = ['--primary', '--muted', '--green-text', '--danger-text', '--amber-text', '--secondary-text'];
const FONDS = ['--neutral', '--surface', '--surface-2', '--surface-3'];
const SUR_REMPLISSAGE = [
  ['--on-primary', '--primary'],
  ['--on-accent', '--green'],
  ['--on-accent', '--danger'],
  ['--on-accent', '--amber'],
  ['--on-accent', '--secondary'],
];

describe.each([
  ['clair', ':root'],
  ['sombre', ":root[data-theme='dark']"],
])('jetons du thème %s', (_nom, selecteur) => {
  const t = { ...jetons(':root'), ...jetons(selecteur) };

  it.each(TEXTES.flatMap((texte) => FONDS.map((fond) => [texte, fond])))('%s sur %s atteint 4,5:1', (texte, fond) => {
    expect(contraste(t[texte], t[fond])).toBeGreaterThanOrEqual(4.5);
  });

  it.each([
    ['--side-ink', '--side-bg'],
    ['--side-muted', '--side-bg'],
  ])('sidebar : %s sur %s atteint 4,5:1', (texte, fond) => {
    expect(contraste(t[texte], t[fond])).toBeGreaterThanOrEqual(4.5);
  });

  it.each(SUR_REMPLISSAGE)('%s sur %s atteint 4,5:1', (texte, fond) => {
    expect(contraste(t[texte], t[fond])).toBeGreaterThanOrEqual(4.5);
  });
});
