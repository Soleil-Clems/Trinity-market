import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { accueil, destinationApresConnexion, estPublique, peut, peutAcceder } from './routes';

const routeur = { pathname: '/', asPath: '/', replace: vi.fn(), push: vi.fn(), isReady: true, query: {} };
const auth = { statut: 'anonyme', role: null };

vi.mock('next/router', () => ({ useRouter: () => routeur }));
vi.mock('./AuthProvider', () => ({ useAuth: () => auth }));

const { default: Garde } = await import('./Garde');

function aller(chemin) {
  routeur.pathname = chemin.split('?')[0];
  routeur.asPath = chemin;
}

describe('règles d’accès', () => {
  it('distingue les pages publiques', () => {
    expect(estPublique('/')).toBe(true);
    expect(estPublique('/reinitialiser?token=abc')).toBe(true);
    expect(estPublique('/dashboard')).toBe(false);
  });

  it('applique les rôles', () => {
    expect(peutAcceder('EMPLOYEE', '/employe/heures')).toBe(true);
    expect(peutAcceder('EMPLOYEE', '/dashboard')).toBe(false);
    expect(peutAcceder('MANAGER', '/corrections')).toBe(true);
    expect(peutAcceder('MANAGER', '/employe')).toBe(false);
    expect(peutAcceder(null, '/supervision')).toBe(false);
    expect(peutAcceder(null, '/')).toBe(true);
  });

  it('renvoie vers la page demandée seulement si elle est sûre et autorisée', () => {
    expect(destinationApresConnexion('MANAGER', '/temps?id=AT-0211')).toBe('/temps?id=AT-0211');
    expect(destinationApresConnexion('EMPLOYEE', '/dashboard')).toBe('/employe');
    expect(destinationApresConnexion('ADMIN', '//evil.example')).toBe('/dashboard');
    expect(destinationApresConnexion('ADMIN', 'https://evil.example')).toBe('/dashboard');
    expect(accueil('MANAGER')).toBe('/supervision');
  });

  it('réserve les actions sensibles', () => {
    expect(peut.creerEquipe('ADMIN')).toBe(true);
    expect(peut.creerEquipe('MANAGER')).toBe(false);
    expect(peut.changerRole('MANAGER')).toBe(false);
    expect(peut.creerCollaborateur('EMPLOYEE')).toBe(false);
  });
});

describe('Garde', () => {
  beforeEach(() => {
    routeur.replace.mockClear();
  });

  it('renvoie une personne non connectée vers la connexion avec retour', () => {
    aller('/temps?id=AT-0211');
    Object.assign(auth, { statut: 'anonyme', role: null });
    render(<Garde>contenu protégé</Garde>);
    expect(screen.queryByText('contenu protégé')).not.toBeInTheDocument();
    expect(routeur.replace).toHaveBeenCalledWith({ pathname: '/', query: { suivant: '/temps?id=AT-0211' } });
  });

  it('renvoie à la connexion sans retour après une déconnexion volontaire', () => {
    aller('/employe/heures');
    Object.assign(auth, { statut: 'deconnecte', role: null });
    render(<Garde>contenu protégé</Garde>);
    expect(routeur.replace).toHaveBeenCalledWith('/');
  });

  it('attend la session avant de décider', () => {
    aller('/dashboard');
    Object.assign(auth, { statut: 'inconnu', role: null });
    render(<Garde>contenu protégé</Garde>);
    expect(screen.getByRole('status')).toHaveTextContent('Chargement');
    expect(routeur.replace).not.toHaveBeenCalled();
  });

  it('affiche la page 403 quand le rôle ne suffit pas', () => {
    aller('/dashboard');
    Object.assign(auth, { statut: 'connecte', role: 'EMPLOYEE' });
    render(<Garde>contenu protégé</Garde>);
    expect(screen.getByRole('heading', { level: 1, name: 'Accès refusé' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Revenir à mon espace' })).toHaveAttribute('href', '/employe');
  });

  it('laisse passer le bon rôle', () => {
    aller('/dashboard');
    Object.assign(auth, { statut: 'connecte', role: 'MANAGER' });
    render(<Garde>contenu protégé</Garde>);
    expect(screen.getByText('contenu protégé')).toBeInTheDocument();
  });

  it('laisse les pages publiques accessibles sans session', () => {
    aller('/mot-de-passe-oublie');
    Object.assign(auth, { statut: 'anonyme', role: null });
    render(<Garde>formulaire</Garde>);
    expect(screen.getByText('formulaire')).toBeInTheDocument();
  });
});
