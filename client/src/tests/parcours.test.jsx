import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';
import { describe, expect, it, vi } from 'vitest';
import { creerQueryClient } from '@/shared/api/query';
import { ToastProvider } from '@/shared/ui';
import { AuthProvider } from '@/features/auth/AuthProvider';
import { api, setSession, unwrap } from '@/shared/api/client';

const routeur = {
  pathname: '/',
  asPath: '/',
  query: {},
  isReady: true,
  replace: vi.fn(() => Promise.resolve(true)),
  push: vi.fn(),
  events: { on: vi.fn(), off: vi.fn() },
};
vi.mock('next/router', () => ({ useRouter: () => routeur }));

const { default: Connexion } = await import('@/pages/index');
const { default: Supervision } = await import('@/pages/supervision');

function monter(page) {
  return render(
    <QueryClientProvider client={creerQueryClient()}>
      <ToastProvider>
        <AuthProvider>{page}</AuthProvider>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

describe('page de connexion', () => {
  it('est accessible et annonce les erreurs', async () => {
    const user = userEvent.setup();
    const { container } = monter(<Connexion />);
    const email = screen.getByLabelText('Email professionnel');
    const motDePasse = screen.getByLabelText('Mot de passe');
    expect(email).toHaveAttribute('autocomplete', 'username');
    expect(motDePasse).toHaveAttribute('autocomplete', 'current-password');
    expect(await axe(container)).toHaveNoViolations();

    await user.type(email, 'personne@trinitymarket.fr');
    await user.type(motDePasse, 'secret');
    await user.click(screen.getByRole('button', { name: 'Se connecter' }));
    expect(await screen.findByText('Email ou mot de passe incorrect.')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Email ou mot de passe incorrect.');
  });

  it('affiche le délai après trop de tentatives', async () => {
    const user = userEvent.setup();
    monter(<Connexion />);
    await user.type(screen.getByLabelText('Email professionnel'), 'personne@trinitymarket.fr');
    await user.type(screen.getByLabelText('Mot de passe'), 'secret');
    const bouton = screen.getByRole('button', { name: 'Se connecter' });
    for (let i = 0; i < 5; i += 1) {
      await user.click(bouton);
      await waitFor(() => expect(bouton).not.toHaveAttribute('aria-busy'));
    }
    expect(await screen.findByText(/Trop de tentatives\. Réessayez dans/)).toBeInTheDocument();
    expect(bouton).toBeDisabled();
  });

  it('redirige vers la page demandée après connexion', async () => {
    const user = userEvent.setup();
    routeur.query = { suivant: '/corrections' };
    monter(<Connexion />);
    await user.type(screen.getByLabelText('Email professionnel'), 'sophie.l@trinitymarket.fr');
    await user.type(screen.getByLabelText('Mot de passe'), 'demonstration');
    await user.click(screen.getByRole('button', { name: 'Se connecter' }));
    await waitFor(() => expect(routeur.replace).toHaveBeenCalledWith('/corrections'));
    routeur.query = {};
  });
});

describe('layout', () => {
  it('pose le lien d’évitement, les landmarks, la page courante et le menu mobile', async () => {
    const user = userEvent.setup();
    setSession(unwrap(await api.POST('/auth/login', { body: { email: 'sophie.l@trinitymarket.fr', password: 'x' } })));
    routeur.pathname = '/supervision';
    routeur.asPath = '/supervision';
    const { container } = monter(<Supervision />);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Supervision' }, { timeout: 4000 }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Aller au contenu' })).toHaveAttribute('href', '#contenu');
    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveAttribute('id', 'contenu');
    const nav = screen.getByRole('navigation', { name: 'Navigation principale' });
    expect(within(nav).getByRole('link', { name: 'Supervision' })).toHaveAttribute('aria-current', 'page');
    expect(within(nav).queryByRole('link', { name: /Mes heures/ })).not.toBeInTheDocument();

    const menu = screen.getByRole('button', { name: 'Menu' });
    expect(menu).toHaveAttribute('aria-expanded', 'false');
    await user.click(menu);
    expect(menu).toHaveAttribute('aria-expanded', 'true');
    await user.keyboard('{Escape}');
    expect(menu).toHaveAttribute('aria-expanded', 'false');

    expect(await axe(container)).toHaveNoViolations();
  });
});
