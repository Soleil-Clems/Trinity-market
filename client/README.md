# Client web Time Manager

Next.js 16 (Pages Router), export statique servi par Nginx. Le front ne parle qu'à l'API REST décrite dans [`../openapi.yaml`](../openapi.yaml).

## Commandes

| Commande | Rôle |
| --- | --- |
| `npm run dev` | Serveur de développement : vrai backend, mocks seulement pour les routes qu'il n'a pas encore |
| `npm run build` | Export statique dans `out/` |
| `npm test` | Tests Vitest (composants + jest-axe, gardes, client API, contrastes) |
| `npm run lint` | ESLint, règles jsx-a11y `strict` bloquantes |
| `npm run typecheck` | TypeScript sans émission |
| `npm run format` | Prettier |
| `npm run api:gen` | Régénère `src/shared/api/schema.d.ts` depuis le contrat |

## Variables d'environnement

| Variable | Défaut | Effet |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | `/api` | Base de l'API (Traefik route `/api` vers le backend) |
| `NEXT_PUBLIC_API_MOCKING` | partiel en dev, inactif en build | `on` simule toute l'API (démo hors ligne), `off` coupe tous les mocks |

Le Dockerfile fixe `NEXT_PUBLIC_API_MOCKING=off` : l'image de production appelle toujours le vrai backend.

## Mocks

En dev, seules les routes absentes du backend sont simulées : la liste est `ROUTES_SANS_BACKEND` dans `src/mocks/handlers.js`, à vider au fur et à mesure que le backend les livre. Le reste part vers la vraie API.

`src/mocks/` est un faux serveur MSW qui implémente toutes les routes du contrat, avec le même cloisonnement que le backend (un employé voit ses données, un manager ses équipes, un admin tout). Les données de démo vivent dans le `localStorage` du navigateur (clé `tm-mock-db-v1`), et la page de connexion propose de les réinitialiser.

Comptes de démonstration, avec n'importe quel mot de passe :

- employée : `camille.m@trinitymarket.fr`
- manager : `sophie.l@trinitymarket.fr`, qui ne voit que Service client A
- administrateur : `alexandre.g@trinitymarket.fr`

Les mots de passe `incorrect` et les emails inconnus renvoient 401. Après 5 échecs, la route renvoie 429 avec `Retry-After`. Le bouton Microsoft simule le retour d'Entra ID.

## Organisation

```
src/
  features/  auth, users, teams, clock, dashboard, messages, reports
  shared/    api (client typé, TanStack Query), ui (design system), layout (AppShell)
  mocks/     seed, base de démo, handlers MSW
  pages/     une page par route
  tests/     parcours de pages, contrastes AA
```

### Authentification

- Le jeton d'accès reste en mémoire (`shared/api/client.ts`). Le renouvellement passe par `POST /auth/refresh` et le cookie httpOnly.
- Sur une réponse 401, le client renouvelle la session une seule fois, puis rejoue la requête.
- Sur une réponse 403, un événement est émis et un toast s'affiche.

### Gardes

- Les règles d'accès sont dans `features/auth/routes.js`. Leur mise en œuvre est dans `Garde.jsx`.
- Comme l'export est statique, il n'y a pas de middleware : la garde s'exécute côté client.
- La vraie sécurité reste côté backend (B-06).

### Correction d'une journée

- Le front affiche une journée (arrivée, départ, pause). L'API stocke des sessions.
- `features/clock/correction.js` traduit une correction en `PATCH` et `POST` sur les sessions.
- `groupeJournal.js` regroupe les entrées d'audit d'une même correction.

## Écarts avec l'ADR 0003

L'ADR [0003](../docs/adr/0003-frontend-nextjs-typescript.md) prévoit Tailwind et shadcn/ui. Le client garde une feuille CSS à jetons (`src/styles/globals.css`) et son propre design system (`src/shared/ui`), déjà accessible et testé. Les pages et composants existants sont restés en JavaScript (`allowJs`). Le code d'infrastructure (client API, configuration) est en TypeScript. Ces deux écarts sont à valider par l'équipe ou à inscrire dans un nouvel ADR.
