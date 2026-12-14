import { useState } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import AppShell from '@/shared/layout/AppShell';
import { ApiError } from '@/shared/api/client';
import { SelectField, TextField, useToast } from '@/shared/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { peut } from '@/features/auth/routes';
import { useEnregistrerUser, useUsers } from '@/features/users/hooks';
import { useTeams } from '@/features/teams/hooks';
import { DEPARTEMENTS, DUREES, JOURS, PAUSES, ROLES, initials } from '@/features/users/modele';

const DEFAULTS = {
  prenom: '',
  nom: '',
  email: '',
  role: 'Employé',
  equipe: '',
  departement: '',
  telephone: '',
  debut: '08:00',
  fin: '16:00',
  pause: '1h00',
  duree: '35',
  teletravail: [],
};
const CHAMPS_API = {
  firstName: 'prenom',
  lastName: 'nom',
  email: 'email',
  phone: 'telephone',
  role: 'role',
  contractMinutesPerWeek: 'duree',
  teamIds: 'equipe',
};

function Fiche({ id, initial, teams }) {
  const router = useRouter();
  const { role: monRole } = useAuth();
  const enregistrer = useEnregistrerUser();
  const { notifier, erreur } = useToast();
  const creating = id === 'nouveau';
  const [original, setOriginal] = useState(initial);
  const [form, setForm] = useState(initial);
  const [erreurs, setErreurs] = useState({});
  const changerRole = peut.changerRole(monRole);
  const rolesPossibles = changerRole ? ROLES : creating ? ['Employé'] : [form.role];

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const toggle = (d) =>
    setForm({
      ...form,
      teletravail: form.teletravail.includes(d) ? form.teletravail.filter((x) => x !== d) : [...form.teletravail, d],
    });
  const dirty = JSON.stringify(form) !== JSON.stringify(original);
  const fullName = `${form.prenom} ${form.nom}`.trim();
  const n = form.teletravail.length;

  async function submit(e) {
    e.preventDefault();
    const suivantes = {};
    if (!form.nom.trim()) suivantes.nom = 'Nom obligatoire.';
    if (!form.prenom.trim()) suivantes.prenom = 'Prénom obligatoire.';
    if (!/^\S+@\S+\.\S+$/.test(form.email)) suivantes.email = 'Email invalide.';
    if (!form.equipe) suivantes.equipe = 'Choisissez une équipe.';
    setErreurs(suivantes);
    if (Object.keys(suivantes).length) return;
    try {
      const u = await enregistrer.mutateAsync({ id: creating ? null : id, avant: original, apres: form, changerRole });
      notifier(creating ? 'Collaborateur créé. Un lien d’activation lui a été envoyé.' : 'Modifications enregistrées.');
      if (creating) router.replace(`/collaborateur?id=${u.id}`);
      else setOriginal(form);
    } catch (err) {
      if (err instanceof ApiError && err.fields.length) {
        setErreurs(Object.fromEntries(err.fields.map((f) => [CHAMPS_API[f.field] || f.field, f.message])));
      }
      if (!(err instanceof ApiError) || err.status !== 403)
        erreur(err instanceof ApiError ? err.message : 'Enregistrement impossible.');
    }
  }

  function cancel() {
    if (creating) router.push('/dashboard');
    else {
      setForm(original);
      setErreurs({});
      notifier('Modifications annulées.');
    }
  }

  return (
    <AppShell titre={creating ? 'Nouveau collaborateur' : `Fiche de ${fullName}`} actif="dashboard">
      <header className="head">
        <div>
          <h1>{creating ? 'Nouveau collaborateur' : 'Modifier le collaborateur'}</h1>
          <p className="sub">
            Mettez à jour les informations essentielles, les horaires et le planning de télétravail.
          </p>
        </div>
        <div className="actions">
          <Link className="btn" href="/dashboard">
            Retour à la liste
          </Link>
          {!creating && (
            <Link className="btn" href={`/temps?id=${id}`}>
              Temps de travail
            </Link>
          )}
        </div>
      </header>

      <form id="fiche" className="card fiche" onSubmit={submit} noValidate>
        <div className="identity">
          <span className={`avatar big ${form.role === 'Administrateur' ? 'dark' : ''}`} aria-hidden="true">
            {form.prenom || form.nom ? initials(form) : '?'}
          </span>
          <div>
            <div className="who">
              <b>{fullName || 'Nouveau collaborateur'}</b>
              <span className={`role-${ROLES.indexOf(form.role)}`}>{form.role}</span>
            </div>
            <small>{[form.departement, form.email].filter(Boolean).join(' • ') || 'Informations à compléter'}</small>
            {!creating && <small>Matricule : {initial.matricule}</small>}
          </div>
        </div>

        <div className="block">
          <h2>Informations</h2>
          <div className="grid">
            <TextField
              label="Nom de famille"
              required
              autoComplete="off"
              value={form.nom}
              erreur={erreurs.nom}
              onChange={set('nom')}
            />
            <TextField
              label="Prénom"
              required
              autoComplete="off"
              value={form.prenom}
              erreur={erreurs.prenom}
              onChange={set('prenom')}
            />
            <TextField
              label="Email professionnel"
              required
              type="email"
              autoComplete="off"
              value={form.email}
              erreur={erreurs.email}
              onChange={set('email')}
            />
            <TextField
              label="Téléphone professionnel"
              type="tel"
              autoComplete="off"
              value={form.telephone}
              erreur={erreurs.telephone}
              onChange={set('telephone')}
            />
            <SelectField
              label="Rôle attribué"
              value={form.role}
              onChange={set('role')}
              disabled={rolesPossibles.length < 2}
              aide={changerRole ? undefined : 'Seul un administrateur peut changer un rôle.'}
            >
              {rolesPossibles.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </SelectField>
            <SelectField
              label="Équipe"
              required
              value={form.equipe}
              erreur={erreurs.equipe}
              onChange={(e) => {
                const t = teams.find((x) => x.id === e.target.value);
                setForm({ ...form, equipe: e.target.value, departement: t ? t.departement : form.departement });
              }}
            >
              <option value="">Sélectionner une équipe</option>
              {DEPARTEMENTS.filter((d) => teams.some((t) => t.departement === d)).map((d) => (
                <optgroup key={d} label={d}>
                  {teams
                    .filter((t) => t.departement === d)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.nom}
                      </option>
                    ))}
                </optgroup>
              ))}
              {teams
                .filter((t) => !DEPARTEMENTS.includes(t.departement))
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nom}
                  </option>
                ))}
            </SelectField>
          </div>
        </div>

        <div className="block">
          <h2>Horaires de travail standards</h2>
          <div className="grid four">
            <TextField label="Heure de début" required type="time" value={form.debut} onChange={set('debut')} />
            <TextField label="Heure de fin" required type="time" value={form.fin} onChange={set('fin')} />
            <SelectField label="Pause déjeuner" value={form.pause} onChange={set('pause')}>
              {PAUSES.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </SelectField>
            <SelectField label="Durée hebdomadaire" value={form.duree} onChange={set('duree')}>
              {DUREES.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </SelectField>
          </div>
        </div>

        <div className="block">
          <div className="block-head">
            <h2 id="titre-teletravail">Jours fixes en télétravail</h2>
            <small>
              {n === 0 ? 'Aucun jour sélectionné' : `${n} jour${n > 1 ? 's' : ''} sélectionné${n > 1 ? 's' : ''}`}
            </small>
          </div>
          <div className="days" role="group" aria-labelledby="titre-teletravail">
            {JOURS.map((d) => (
              <button type="button" key={d} aria-pressed={form.teletravail.includes(d)} onClick={() => toggle(d)}>
                {d}
                <small>{form.teletravail.includes(d) ? 'Télétravail' : 'Présentiel'}</small>
              </button>
            ))}
          </div>
        </div>

        <div className="fiche-foot">
          <small>
            {creating ? 'Profil non encore enregistré' : dirty ? 'Modifications non enregistrées' : 'À jour'}
          </small>
          <div className="actions">
            <button type="button" className="btn" onClick={cancel}>
              Annuler
            </button>
            <button
              type="submit"
              className="btn primary"
              disabled={(!dirty && !creating) || enregistrer.isPending}
              aria-busy={enregistrer.isPending || undefined}
            >
              Enregistrer
            </button>
          </div>
        </div>
      </form>
    </AppShell>
  );
}

export default function PageCollaborateur() {
  const router = useRouter();
  const id = router.isReady ? String(router.query.id || '') : null;
  const { users, ready } = useUsers();
  const { teams, ready: equipesPretes } = useTeams();

  if (!ready || !equipesPretes || id == null) {
    return (
      <AppShell titre="Collaborateur" actif="dashboard">
        <h1 className="sr-only">Collaborateur</h1>
        <p className="app-loading" role="status">
          Chargement…
        </p>
      </AppShell>
    );
  }

  const trouve = users.find((u) => u.id === id);
  if (id !== 'nouveau' && !trouve) {
    return (
      <AppShell titre="Collaborateur introuvable" actif="dashboard">
        <h1>Collaborateur introuvable</h1>
        <p className="sub">
          Il ne fait peut-être pas partie de vos équipes. <Link href="/dashboard">Retour à la liste</Link>
        </p>
      </AppShell>
    );
  }

  const initial = trouve ? { ...DEFAULTS, ...trouve } : DEFAULTS;
  return <Fiche key={id} id={id} initial={initial} teams={teams} />;
}
