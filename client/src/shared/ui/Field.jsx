import { useId } from 'react';

function useChamp(id, aide, erreur) {
  const auto = useId();
  const champ = id || auto;
  const aideId = aide ? `${champ}-aide` : undefined;
  const erreurId = erreur ? `${champ}-erreur` : undefined;
  const decrit = [aideId, erreurId].filter(Boolean).join(' ') || undefined;
  return { champ, aideId, erreurId, decrit };
}

function Pied({ aide, aideId, erreur, erreurId }) {
  return (
    <>
      {aide && (
        <small id={aideId} className="field-hint">
          {aide}
        </small>
      )}
      {erreur && (
        <p id={erreurId} className="error">
          {erreur}
        </p>
      )}
    </>
  );
}

export function TextField({ label, aide, erreur, id, className = '', ...input }) {
  const c = useChamp(id, aide, erreur);
  return (
    <div className={`field ${className}`.trim()}>
      <label htmlFor={c.champ}>{label}</label>
      <input id={c.champ} aria-describedby={c.decrit} aria-invalid={erreur ? true : undefined} {...input} />
      <Pied aide={aide} aideId={c.aideId} erreur={erreur} erreurId={c.erreurId} />
    </div>
  );
}

export function DateField(props) {
  return <TextField type="date" {...props} />;
}

export function SelectField({ label, aide, erreur, id, className = '', children, ...select }) {
  const c = useChamp(id, aide, erreur);
  return (
    <div className={`field ${className}`.trim()}>
      <label htmlFor={c.champ}>{label}</label>
      <select id={c.champ} aria-describedby={c.decrit} aria-invalid={erreur ? true : undefined} {...select}>
        {children}
      </select>
      <Pied aide={aide} aideId={c.aideId} erreur={erreur} erreurId={c.erreurId} />
    </div>
  );
}

export function CheckboxField({ label, aide, erreur, id, className = '', ...input }) {
  const c = useChamp(id, aide, erreur);
  return (
    <div className={`field ${className}`.trim()}>
      <div className="field-check">
        <input
          id={c.champ}
          type="checkbox"
          aria-describedby={c.decrit}
          aria-invalid={erreur ? true : undefined}
          {...input}
        />
        <label htmlFor={c.champ}>{label}</label>
      </div>
      <Pied aide={aide} aideId={c.aideId} erreur={erreur} erreurId={c.erreurId} />
    </div>
  );
}
