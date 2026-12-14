import { useState } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';
import { describe, expect, it } from 'vitest';
import {
  Button,
  CheckboxField,
  DateField,
  Modal,
  Segmented,
  SelectField,
  Table,
  TextField,
  ToastProvider,
  useToast,
} from './index';

const LIGNES = [
  { id: 1, nom: 'Camille', heures: 35 },
  { id: 2, nom: 'Anna', heures: 39 },
  { id: 3, nom: 'Bruno', heures: 30 },
];
const COLONNES = [
  { id: 'nom', label: 'Nom', tri: (l) => l.nom, cell: (l) => l.nom },
  { id: 'heures', label: 'Heures', tri: (l) => l.heures, cell: (l) => l.heures },
];

function DemoModale() {
  const [ouvert, setOuvert] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOuvert(true)}>
        Ouvrir
      </button>
      <Modal ouvert={ouvert} titre="Confirmer" onFermer={() => setOuvert(false)}>
        <TextField label="Motif" />
        <button type="button">Valider</button>
      </Modal>
    </>
  );
}

function DemoToast() {
  const { notifier } = useToast();
  return (
    <button type="button" onClick={() => notifier('Enregistré')}>
      Notifier
    </button>
  );
}

function DemoPeriode() {
  const [valeur, setValeur] = useState('a');
  return (
    <Segmented
      label="Période"
      valeur={valeur}
      onChange={setValeur}
      options={[
        { id: 'a', label: 'Semaine' },
        { id: 'b', label: 'Mois' },
        { id: 'c', label: 'Année' },
      ]}
    />
  );
}

describe('design system', () => {
  it('ne présente aucune violation axe', async () => {
    const { container } = render(
      <ToastProvider>
        <main>
          <h1>Composants</h1>
          <Button variante="primaire">Enregistrer</Button>
          <Button chargement>Envoi</Button>
          <TextField label="Email" erreur="Adresse invalide" aide="Adresse professionnelle" />
          <SelectField label="Équipe">
            <option>Service client</option>
          </SelectField>
          <CheckboxField label="Suivre la ponctualité" />
          <DateField label="Début" />
          <DemoPeriode />
          <Table legende="Heures" colonnes={COLONNES} lignes={LIGNES} parPage={2} />
          <DemoToast />
        </main>
      </ToastProvider>,
    );
    expect(await axe(container)).toHaveNoViolations();
  });

  it('relie le libellé, l’aide et l’erreur au champ', () => {
    render(<TextField label="Email" aide="Adresse professionnelle" erreur="Adresse invalide" />);
    const champ = screen.getByLabelText('Email');
    expect(champ).toHaveAttribute('aria-invalid', 'true');
    expect(champ).toHaveAccessibleDescription('Adresse professionnelle Adresse invalide');
  });

  it('garde le focus dans la modale, se ferme avec Échap et rend le focus', async () => {
    const user = userEvent.setup();
    render(<DemoModale />);
    const declencheur = screen.getByRole('button', { name: 'Ouvrir' });
    await user.click(declencheur);
    const dialogue = screen.getByRole('dialog', { name: 'Confirmer' });
    expect(dialogue).toHaveAttribute('aria-modal', 'true');
    const fermer = within(dialogue).getByRole('button', { name: 'Fermer' });
    expect(fermer).toHaveFocus();
    await user.tab();
    await user.tab();
    expect(within(dialogue).getByRole('button', { name: 'Valider' })).toHaveFocus();
    await user.tab();
    expect(fermer).toHaveFocus();
    await user.tab({ shift: true });
    expect(within(dialogue).getByRole('button', { name: 'Valider' })).toHaveFocus();
    expect(await axe(dialogue)).toHaveNoViolations();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(declencheur).toHaveFocus();
  });

  it('trie le tableau, annonce le tri et pagine', async () => {
    const user = userEvent.setup();
    render(<Table legende="Heures" colonnes={COLONNES} lignes={LIGNES} parPage={2} />);
    const entete = screen.getByRole('columnheader', { name: /Heures/ });
    expect(entete).toHaveAttribute('scope', 'col');
    expect(entete).toHaveAttribute('aria-sort', 'none');
    await user.click(within(entete).getByRole('button'));
    expect(entete).toHaveAttribute('aria-sort', 'ascending');
    expect(screen.getByText('Tableau trié par Heures, ordre croissant.')).toBeInTheDocument();
    let cellules = screen
      .getAllByRole('row')
      .slice(1)
      .map((r) => within(r).getAllByRole('cell')[0].textContent);
    expect(cellules).toEqual(['Bruno', 'Camille']);
    await user.click(within(entete).getByRole('button'));
    expect(entete).toHaveAttribute('aria-sort', 'descending');
    await user.click(screen.getByRole('button', { name: 'Suivant' }));
    cellules = screen
      .getAllByRole('row')
      .slice(1)
      .map((r) => within(r).getAllByRole('cell')[0].textContent);
    expect(cellules).toEqual(['Bruno']);
    expect(screen.getByText('Page 2 sur 2.')).toBeInTheDocument();
  });

  it('annonce les notifications dans une région polie', async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <DemoToast />
      </ToastProvider>,
    );
    const region = screen.getByRole('status');
    expect(region).toHaveAttribute('aria-live', 'polite');
    await user.click(screen.getByRole('button', { name: 'Notifier' }));
    expect(region).toHaveTextContent('Enregistré');
  });

  it('change de période au clavier', async () => {
    const user = userEvent.setup();
    render(<DemoPeriode />);
    const semaine = screen.getByRole('radio', { name: 'Semaine' });
    expect(semaine).toHaveAttribute('aria-checked', 'true');
    await user.tab();
    expect(semaine).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    const mois = screen.getByRole('radio', { name: 'Mois' });
    expect(mois).toHaveAttribute('aria-checked', 'true');
    expect(mois).toHaveFocus();
    await user.keyboard('{End}');
    expect(screen.getByRole('radio', { name: 'Année' })).toHaveAttribute('aria-checked', 'true');
    await user.keyboard('{ArrowRight}');
    expect(semaine).toHaveAttribute('aria-checked', 'true');
  });
});
