import { useState } from 'react';
import Head from 'next/head';
import {
  Button,
  CheckboxField,
  DateField,
  Modal,
  Segmented,
  SelectField,
  Table,
  TextField,
  useToast,
} from '@/shared/ui';
import { useTheme } from '@/shared/useTheme';

const JETONS = [
  ['--primary', 'Texte principal, bouton principal'],
  ['--secondary-text', 'Texte secondaire'],
  ['--green', 'Accent, navigation active'],
  ['--green-text', 'Succès, texte vert'],
  ['--amber-text', 'Avertissement'],
  ['--danger-text', 'Erreur'],
  ['--muted', 'Texte discret'],
  ['--neutral', 'Fond de page'],
  ['--surface', 'Cartes'],
  ['--line', 'Bordures'],
];

const PERSONNES = [
  { id: 1, nom: 'Camille Martin', equipe: 'Service client A', heures: 2205 },
  { id: 2, nom: 'Inès Haddad', equipe: 'Service client A', heures: 2100 },
  { id: 3, nom: 'Hugo Lefèvre', equipe: 'Service client A', heures: 1980 },
  { id: 4, nom: 'Karim Benali', equipe: 'Entrepôt, poste du matin', heures: 2460 },
  { id: 5, nom: 'Nadia Rousseau', equipe: 'Entrepôt, poste du matin', heures: 2130 },
  { id: 6, nom: 'Léa Nguyen', equipe: 'Plateforme e-commerce', heures: 2040 },
  { id: 7, nom: 'Claire Fontaine', equipe: 'Contrôle de gestion', heures: 2100 },
];

const heures = (m) => `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`;

export default function DesignSystem() {
  const { notifier, erreur } = useToast();
  const [modale, setModale] = useState(false);
  const [periode, setPeriode] = useState('semaine');
  const { choisi, appliquer } = useTheme();
  const [email, setEmail] = useState('camille.m@');

  const emailInvalide = !/^\S+@\S+\.\S+$/.test(email);

  return (
    <main id="contenu" className="main" tabIndex={-1}>
      <Head>
        <title>Design system · Time Manager</title>
      </Head>
      <div className="content ds-grid">
        <header className="head">
          <div>
            <h1>Design system</h1>
            <p className="sub">Les composants partagés par toutes les pages. Chacun est testé avec jest-axe.</p>
          </div>
          <Segmented
            label="Thème"
            valeur={choisi}
            onChange={appliquer}
            options={[
              { id: 'systeme', label: 'Système' },
              { id: 'light', label: 'Clair' },
              { id: 'dark', label: 'Sombre' },
            ]}
          />
        </header>

        <section className="card pad ds-section" aria-labelledby="ds-couleurs">
          <h2 id="ds-couleurs">Couleurs</h2>
          <div className="ds-swatches">
            {JETONS.map(([jeton, usage]) => (
              <div key={jeton} className="ds-swatch">
                <i style={{ background: `var(${jeton})` }} />
                <b>{jeton}</b>
                <span className="muted">{usage}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="card pad ds-section" aria-labelledby="ds-boutons">
          <h2 id="ds-boutons">Boutons</h2>
          <div className="ds-row">
            <Button variante="primaire">Enregistrer</Button>
            <Button>Annuler</Button>
            <Button variante="danger">Supprimer</Button>
            <Button variante="lien">Lien d’action</Button>
            <Button variante="primaire" chargement>
              Envoi…
            </Button>
            <Button disabled>Indisponible</Button>
          </div>
        </section>

        <section className="card pad ds-section" aria-labelledby="ds-champs">
          <h2 id="ds-champs">Champs de formulaire</h2>
          <div className="ds-form">
            <TextField
              label="Email professionnel"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              erreur={emailInvalide ? 'Adresse incomplète.' : undefined}
            />
            <TextField label="Motif" aide="5 caractères minimum, conservé dans l’historique." />
            <SelectField label="Équipe" defaultValue="sc-a">
              <option value="sc-a">Service client A</option>
              <option value="ops">Entrepôt, poste du matin</option>
            </SelectField>
            <DateField label="Date de début" defaultValue="2026-10-19" />
            <CheckboxField label="Suivre la ponctualité" defaultChecked aide="Pour les équipes à horaires fixes." />
          </div>
        </section>

        <section className="card pad ds-section" aria-labelledby="ds-periode">
          <h2 id="ds-periode">Sélecteur de période</h2>
          <p className="muted">
            Flèches gauche et droite pour changer de période, Début et Fin pour aller aux extrémités.
          </p>
          <Segmented
            label="Période"
            valeur={periode}
            onChange={setPeriode}
            options={[
              { id: 'semaine', label: 'Cette semaine' },
              { id: 'precedente', label: 'Semaine dernière' },
              { id: 'quatre', label: '4 dernières semaines' },
            ]}
          />
        </section>

        <section className="card ds-section" aria-labelledby="ds-tableau">
          <h2 id="ds-tableau" className="pad flush">
            Tableau triable et paginé
          </h2>
          <Table
            legende="Heures de la semaine par collaborateur"
            colonnes={[
              { id: 'nom', label: 'Collaborateur', tri: (p) => p.nom, cell: (p) => <b>{p.nom}</b> },
              { id: 'equipe', label: 'Équipe', tri: (p) => p.equipe, cell: (p) => p.equipe },
              { id: 'heures', label: 'Travaillé', tri: (p) => p.heures, cell: (p) => heures(p.heures) },
            ]}
            lignes={PERSONNES}
            parPage={5}
            pied={`${PERSONNES.length} collaborateurs`}
          />
        </section>

        <section className="card pad ds-section" aria-labelledby="ds-retours">
          <h2 id="ds-retours">Modale et notifications</h2>
          <div className="ds-row">
            <Button onClick={() => setModale(true)}>Ouvrir une modale</Button>
            <Button onClick={() => notifier('Correction enregistrée et historisée.')}>Notification</Button>
            <Button onClick={() => erreur('Le serveur ne répond pas.')}>Notification d’erreur</Button>
          </div>
        </section>
      </div>

      <Modal
        ouvert={modale}
        titre="Refuser la demande ?"
        description="L’employé verra le motif du refus."
        onFermer={() => setModale(false)}
      >
        <TextField label="Motif du refus" />
        <div className="actions end">
          <Button onClick={() => setModale(false)}>Annuler</Button>
          <Button
            variante="primaire"
            onClick={() => {
              setModale(false);
              notifier('Demande refusée.');
            }}
          >
            Refuser
          </Button>
        </div>
      </Modal>
    </main>
  );
}
