import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';

const FOCUSABLES =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export default function Modal({ ouvert, titre, description, onFermer, children }) {
  const boite = useRef(null);
  const fond = useRef(null);
  const fermer = useRef(onFermer);
  const titreId = useId();
  const descriptionId = useId();

  useEffect(() => {
    fermer.current = onFermer;
  });

  useEffect(() => {
    if (!ouvert) return undefined;
    const precedent = document.activeElement;
    const noeud = boite.current;
    const arriere = fond.current;
    const elements = () => [...noeud.querySelectorAll(FOCUSABLES)];
    (elements()[0] || noeud).focus();

    function clavier(e) {
      if (e.key === 'Escape') {
        e.stopPropagation();
        fermer.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const liste = elements();
      if (!liste.length) {
        e.preventDefault();
        return;
      }
      const premier = liste[0];
      const dernier = liste[liste.length - 1];
      if (e.shiftKey && document.activeElement === premier) {
        e.preventDefault();
        dernier.focus();
      } else if (!e.shiftKey && document.activeElement === dernier) {
        e.preventDefault();
        premier.focus();
      }
    }
    function clic(e) {
      if (e.target === arriere) fermer.current();
    }

    noeud.addEventListener('keydown', clavier);
    arriere.addEventListener('mousedown', clic);
    const debordement = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      noeud.removeEventListener('keydown', clavier);
      arriere.removeEventListener('mousedown', clic);
      document.body.style.overflow = debordement;
      if (precedent && typeof precedent.focus === 'function') precedent.focus();
    };
  }, [ouvert]);

  if (!ouvert) return null;

  return createPortal(
    <div className="modal-fond" ref={fond}>
      <div
        ref={boite}
        className="modal card"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titreId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
      >
        <div className="modal-head">
          <div>
            <h2 id={titreId}>{titre}</h2>
            {description && <p id={descriptionId}>{description}</p>}
          </div>
          <button type="button" className="icon-btn-plain" onClick={onFermer} aria-label="Fermer">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}
