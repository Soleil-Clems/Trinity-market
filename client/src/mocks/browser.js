import { setupWorker } from 'msw/browser';
import { handlers, handlersManquants } from './handlers';

export function demarrerMocks(complets) {
  const worker = setupWorker(...(complets ? handlers : handlersManquants));
  return worker.start({
    onUnhandledFrame: 'bypass',
    quiet: true,
    serviceWorker: { url: `${process.env.NEXT_PUBLIC_BASE_PATH || ''}/mockServiceWorker.js` },
  });
}
