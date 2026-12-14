import '@/styles/globals.css';
import { useEffect, useState } from 'react';
import type { AppProps } from 'next/app';
import { useRouter } from 'next/router';
import { Inter, Plus_Jakarta_Sans } from 'next/font/google';
import { QueryClientProvider } from '@tanstack/react-query';
import { creerQueryClient } from '@/shared/api/query';
import { useApiPrete } from '@/shared/api/mocking';
import { ToastProvider, useToast } from '@/shared/ui';
import { AuthProvider } from '@/features/auth/AuthProvider';
import Garde from '@/features/auth/Garde';

const jakarta = Plus_Jakarta_Sans({ subsets: ['latin'] });
const inter = Inter({ subsets: ['latin'] });

function Ecouteurs() {
  const router = useRouter();
  const { erreur } = useToast();

  useEffect(() => {
    const interdit = () => erreur('Action refusée : votre rôle ne le permet pas.');
    window.addEventListener('tm-forbidden', interdit);
    return () => window.removeEventListener('tm-forbidden', interdit);
  }, [erreur]);

  useEffect(() => {
    const focaliser = () => {
      requestAnimationFrame(() => {
        const titre = document.querySelector<HTMLElement>('main h1');
        const cible = titre || document.querySelector<HTMLElement>('main');
        if (!cible) return;
        if (!cible.hasAttribute('tabindex')) cible.setAttribute('tabindex', '-1');
        cible.focus({ preventScroll: false });
      });
    };
    router.events.on('routeChangeComplete', focaliser);
    return () => router.events.off('routeChangeComplete', focaliser);
  }, [router.events]);

  return null;
}

export default function App({ Component, pageProps }: AppProps) {
  const [client] = useState(creerQueryClient);
  const prete = useApiPrete();

  return (
    <>
      <style jsx global>{`
        :root {
          --font-head: ${jakarta.style.fontFamily};
          --font-body: ${inter.style.fontFamily};
        }
      `}</style>
      <QueryClientProvider client={client}>
        <ToastProvider>
          <Ecouteurs />
          {prete ? (
            <AuthProvider>
              <Garde>
                <Component {...pageProps} />
              </Garde>
            </AuthProvider>
          ) : (
            <p className="app-loading" role="status">
              Chargement…
            </p>
          )}
        </ToastProvider>
      </QueryClientProvider>
    </>
  );
}
