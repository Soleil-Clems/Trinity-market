import { useRef } from 'react';

const DEPLACEMENTS = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

export default function Segmented({ label, options, valeur, onChange, className = 'segmented' }) {
  const boutons = useRef([]);

  function clavier(e, index) {
    let cible = null;
    if (e.key in DEPLACEMENTS) cible = (index + DEPLACEMENTS[e.key] + options.length) % options.length;
    if (e.key === 'Home') cible = 0;
    if (e.key === 'End') cible = options.length - 1;
    if (cible == null) return;
    e.preventDefault();
    onChange(options[cible].id);
    boutons.current[cible]?.focus();
  }

  return (
    <div className={className} role="radiogroup" aria-label={label}>
      {options.map((o, i) => {
        const actif = o.id === valeur;
        return (
          <button
            key={o.id}
            ref={(el) => {
              boutons.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={actif}
            tabIndex={actif || (valeur == null && i === 0) ? 0 : -1}
            onClick={() => onChange(o.id)}
            onKeyDown={(e) => clavier(e, i)}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
