import { useTheme } from '@/shared/useTheme';

export default function ThemeBouton({ className = '' }) {
  const { theme, basculer } = useTheme();
  const libelle = theme === 'dark' ? 'Passer en mode clair' : 'Passer en mode sombre';
  return (
    <button
      type="button"
      className={`theme-btn ${className}`.trim()}
      onClick={basculer}
      aria-label={libelle}
      title={libelle}
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {theme === 'dark' ? (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
          </>
        ) : (
          <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
        )}
      </svg>
    </button>
  );
}
