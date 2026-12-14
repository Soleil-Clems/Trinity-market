import { createContext, useCallback, useContext, useMemo, useState } from 'react';

const Contexte = createContext(null);
let compteur = 0;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const retirer = useCallback((id) => setToasts((liste) => liste.filter((t) => t.id !== id)), []);

  const notifier = useCallback(
    (texte, { ton = 'info', duree = 3600 } = {}) => {
      compteur += 1;
      const id = compteur;
      setToasts((liste) => [...liste.slice(-2), { id, texte, ton }]);
      setTimeout(() => retirer(id), duree);
    },
    [retirer],
  );

  const valeur = useMemo(
    () => ({ notifier, erreur: (texte) => notifier(texte, { ton: 'erreur', duree: 5200 }) }),
    [notifier],
  );

  return (
    <Contexte.Provider value={valeur}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast${t.ton === 'erreur' ? ' erreur' : ''}`}>
            {t.texte}
          </div>
        ))}
      </div>
    </Contexte.Provider>
  );
}

const ignorer = (...args) => void args;
const SANS_FOURNISSEUR = { notifier: ignorer, erreur: ignorer };

export function useToast() {
  return useContext(Contexte) ?? SANS_FOURNISSEUR;
}
