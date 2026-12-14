import { useState } from 'react';
import AppShell from '@/shared/layout/AppShell';
import { ApiError, api, setSession, unwrap } from '@/shared/api/client';
import { Button, Modal, TextField, useToast } from '@/shared/ui';
import { useModifierTelephone, useMoi } from '@/features/users/hooks';
import { displayName } from '@/features/users/modele';

function Telephone({ initial }) {
  const modifier = useModifierTelephone();
  const { notifier, erreur } = useToast();
  const [telephone, setTelephone] = useState(initial);

  async function enregistrer(e) {
    e.preventDefault();
    try {
      await modifier.mutateAsync(telephone.trim());
      notifier('Téléphone mis à jour.');
    } catch (err) {
      erreur(err instanceof ApiError ? err.fields[0]?.message || err.message : 'Enregistrement impossible.');
    }
  }

  return (
    <form className="phone-form" onSubmit={enregistrer}>
      <TextField
        label="Téléphone professionnel"
        type="tel"
        autoComplete="tel"
        value={telephone}
        onChange={(e) => setTelephone(e.target.value)}
      />
      <Button type="submit" chargement={modifier.isPending} disabled={telephone.trim() === initial}>
        Enregistrer
      </Button>
    </form>
  );
}

export default function MonProfil() {
  const { moi: user, equipesMoi } = useMoi();
  const { notifier, erreur } = useToast();
  const [suppression, setSuppression] = useState(false);
  const [confirmation, setConfirmation] = useState('');
  const [occupe, setOccupe] = useState(false);

  if (!user) {
    return (
      <AppShell titre="Mon profil">
        <h1 className="sr-only">Mon profil</h1>
        <p className="app-loading" role="status">
          Chargement…
        </p>
      </AppShell>
    );
  }

  const equipe = equipesMoi.find((t) => t.id === user.equipe);

  async function exporter() {
    setOccupe(true);
    try {
      const donnees = unwrap(await api.GET('/me/export'));
      const blob = new Blob([JSON.stringify(donnees, null, 2)], { type: 'application/json' });
      const lien = document.createElement('a');
      lien.href = URL.createObjectURL(blob);
      lien.download = `mes-donnees-${user.matricule}.json`;
      document.body.appendChild(lien);
      lien.click();
      lien.remove();
      URL.revokeObjectURL(lien.href);
      notifier('Vos données ont été téléchargées.');
    } catch {
      erreur('Export impossible pour le moment.');
    }
    setOccupe(false);
  }

  async function supprimer() {
    setOccupe(true);
    try {
      unwrap(await api.DELETE('/me'));
      setSession(null, 'deconnecte');
    } catch {
      erreur('Suppression impossible pour le moment.');
      setOccupe(false);
    }
  }

  return (
    <AppShell titre="Mon profil">
      <header className="emp-head">
        <h1>Mon profil</h1>
        <p className="sub">Vos informations professionnelles et la maîtrise de vos données.</p>
      </header>

      <section className="card pad">
        <h2 className="flush">Informations</h2>
        <dl className="defs">
          <dt>Nom</dt>
          <dd>{displayName(user)}</dd>
          <dt>Matricule</dt>
          <dd>{user.matricule}</dd>
          <dt>Email professionnel</dt>
          <dd>{user.email}</dd>
          <dt>Équipe</dt>
          <dd>{equipe ? `${equipe.nom}${equipe.departement ? ` (${equipe.departement})` : ''}` : 'Aucune'}</dd>
          <dt>Manager</dt>
          <dd>{equipe?.managerNom || '-'}</dd>
          <dt>Contrat</dt>
          <dd>
            {user.duree} h par semaine, créneau {user.debut} - {user.fin}
          </dd>
          <dt>Télétravail</dt>
          <dd>{user.teletravail.length ? user.teletravail.join(', ') : 'Aucun jour'}</dd>
        </dl>
        <Telephone key={user.telephone} initial={user.telephone} />
        <p className="muted small-gap">
          Nom, équipe, contrat et créneaux sont tenus par les RH. Pour les modifier, adressez-vous à votre manager.
        </p>
      </section>

      <section className="card pad section-gap">
        <h2 className="flush">Mes données</h2>
        <ul className="facts">
          <li>
            <b>Ce qui est enregistré :</b> votre identité professionnelle, vos heures d&apos;arrivée et de départ, vos
            pauses et le motif de chaque correction.
          </li>
          <li>
            <b>Ce qui ne l&apos;est jamais :</b> votre position, vos empreintes ou votre visage, votre adresse IP, votre
            activité sur votre poste.
          </li>
          <li>
            <b>Qui y a accès :</b> vous, votre manager pour son équipe, et le service RH.
          </li>
          <li>
            <b>Durée de conservation :</b> 3 ans pour les relevés d&apos;heures, obligation légale.
          </li>
        </ul>
        <div className="actions small-gap">
          <Button onClick={exporter} chargement={occupe}>
            Télécharger mes données
          </Button>
        </div>
      </section>

      <section className="card pad section-gap danger-zone">
        <h2 className="flush">Supprimer mon compte</h2>
        <p className="small-gap">
          Votre compte et vos coordonnées seront effacés. Vos relevés d&apos;heures restent conservés 3 ans sous forme
          anonyme, car la loi l&apos;impose en cas de contrôle ou de litige sur la paie.
        </p>
        <div className="actions small-gap">
          <Button onClick={() => setSuppression(true)}>Supprimer mon compte</Button>
        </div>
      </section>

      <Modal
        ouvert={suppression}
        titre="Supprimer votre compte ?"
        description="Cette action est définitive. Vous serez déconnecté immédiatement."
        onFermer={() => {
          setSuppression(false);
          setConfirmation('');
        }}
      >
        <TextField
          label="Tapez SUPPRIMER pour confirmer"
          value={confirmation}
          onChange={(e) => setConfirmation(e.target.value)}
          autoComplete="off"
        />
        <div className="actions end">
          <Button
            onClick={() => {
              setSuppression(false);
              setConfirmation('');
            }}
          >
            Annuler
          </Button>
          <Button variante="danger" disabled={confirmation !== 'SUPPRIMER'} chargement={occupe} onClick={supprimer}>
            Supprimer définitivement
          </Button>
        </div>
      </Modal>
    </AppShell>
  );
}
