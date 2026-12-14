import { useId, useState } from 'react';

const SENS = { asc: 'ascending', desc: 'descending' };

function comparer(a, b) {
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a).localeCompare(String(b), 'fr', { sensitivity: 'base', numeric: true });
}

function Fleche({ sens }) {
  let trace = <path d="m8 9 4-4 4 4M16 15l-4 4-4-4" />;
  if (sens === 'asc') trace = <path d="m18 15-6-6-6 6" />;
  if (sens === 'desc') trace = <path d="m6 9 6 6 6-6" />;
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {trace}
    </svg>
  );
}

export default function Table({
  legende,
  legendeVisible = false,
  colonnes,
  lignes,
  cle = (l) => l.id,
  parPage = 0,
  triInitial = null,
  vide = 'Aucune donnée.',
  className = '',
  pied,
}) {
  const [tri, setTri] = useState(triInitial);
  const [page, setPage] = useState(0);
  const [annonce, setAnnonce] = useState('');
  const annonceId = useId();

  const colonneTri = tri && colonnes.find((c) => c.id === tri.id);
  const triees = colonneTri
    ? [...lignes].sort((a, b) => comparer(colonneTri.tri(a), colonneTri.tri(b)) * (tri.sens === 'desc' ? -1 : 1))
    : lignes;
  const pages = parPage ? Math.max(1, Math.ceil(triees.length / parPage)) : 1;
  const courante = Math.min(page, pages - 1);
  const visibles = parPage ? triees.slice(courante * parPage, courante * parPage + parPage) : triees;

  function trier(colonne) {
    const sens = tri?.id === colonne.id && tri.sens === 'asc' ? 'desc' : 'asc';
    setTri({ id: colonne.id, sens });
    setPage(0);
    setAnnonce(`Tableau trié par ${colonne.label}, ordre ${sens === 'asc' ? 'croissant' : 'décroissant'}.`);
  }

  function aller(n) {
    setPage(n);
    setAnnonce(`Page ${n + 1} sur ${pages}.`);
  }

  return (
    <>
      <div className={`table-wrap ${className}`.trim()}>
        <table>
          {legende && <caption className={legendeVisible ? undefined : 'sr-only'}>{legende}</caption>}
          <thead>
            <tr>
              {colonnes.map((c) => {
                const actif = tri?.id === c.id;
                let sens;
                if (c.tri) sens = actif ? SENS[tri.sens] : 'none';
                return (
                  <th key={c.id} scope="col" className={c.className} aria-sort={sens}>
                    {c.tri ? (
                      <button type="button" className="th-tri" onClick={() => trier(c)}>
                        {c.label}
                        <Fleche sens={actif ? tri.sens : null} />
                      </button>
                    ) : (
                      c.label
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {visibles.map((l) => (
              <tr key={cle(l)}>
                {colonnes.map((c) => (
                  <td key={c.id} className={c.className}>
                    {c.cell(l)}
                  </td>
                ))}
              </tr>
            ))}
            {!visibles.length && (
              <tr>
                <td colSpan={colonnes.length} className="empty">
                  {vide}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {(pied || pages > 1) && (
        <div className="pager">
          <span>{pied}</span>
          {pages > 1 && (
            <nav aria-label="Pagination du tableau" className="actions">
              <button type="button" className="btn" onClick={() => aller(courante - 1)} disabled={courante === 0}>
                Précédent
              </button>
              <span className="muted">
                Page {courante + 1} sur {pages}
              </span>
              <button
                type="button"
                className="btn"
                onClick={() => aller(courante + 1)}
                disabled={courante >= pages - 1}
              >
                Suivant
              </button>
            </nav>
          )}
        </div>
      )}
      <p id={annonceId} className="sr-only" aria-live="polite">
        {annonce}
      </p>
    </>
  );
}
