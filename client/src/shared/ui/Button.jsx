const CLASSES = { primaire: 'btn primary', secondaire: 'btn', danger: 'btn danger', lien: 'link' };

export default function Button({
  variante = 'secondaire',
  type = 'button',
  chargement = false,
  bloc = false,
  className = '',
  disabled,
  children,
  ...props
}) {
  const classes = [CLASSES[variante], bloc && 'block', className].filter(Boolean).join(' ');
  return (
    <button
      type={type === 'submit' ? 'submit' : 'button'}
      className={classes}
      disabled={disabled || chargement}
      aria-busy={chargement || undefined}
      {...props}
    >
      {children}
    </button>
  );
}
