# AGENTS.md

Austral Backoffice: ops and anti-fraud backoffice for the fictional fintech Monedero Austral SpA. It consumes the
Austral Ledger API (image `ghcr.io/jpozoaravena/austral-ledger`, OpenAPI at https://jpozoaravena.github.io/austral-ledger/).
Portfolio project; all data is fictional.

## Layout

npm workspaces monorepo (Node version in `.nvmrc`).

- `apps/web`: React 19 + Vite + TypeScript SPA (UI copy in Chilean Spanish).
- `apps/bff`: Fastify + TypeScript backend-for-frontend (auth, rules, ledger client).
- `compose.yaml`: ledger + its Postgres/Redis, bff + its Postgres/Redis, web. All images pinned.
- `.github/workflows/ci.yml`: typecheck, lint, tests with coverage, then SonarQube Cloud via OIDC (no token).

## Architecture

One-way layers, organized by `features/<name>/` inside each app:

presentation -> application -> domain -> infrastructure

- No business logic in UI components. Domain code is pure (no framework, no I/O).
- One file, one responsibility (about 200 lines max). No import cycles. Reuse before creating.

## Commands

```bash
npm ci
npm run typecheck
npm run lint
npm test            # all workspaces
npm run test:cov    # writes apps/*/coverage/lcov.info
docker compose --env-file .env config   # validate the stack (copy .env.example to .env first)
npm run db:seed -w @austral/bff         # demo users; refuses NODE_ENV=production (in compose: docker compose run --rm -e NODE_ENV=development bff node dist/scripts/seed.js)
npm run db:generate -w @austral/bff     # new Drizzle migration after editing a *-table.ts schema
```

Per workspace: `npm run dev -w @austral/web` or `-w @austral/bff`.

## Conventions

- Conventional Commits in English (`feat:`, `fix:`, `chore:`, `docs:`, `ci:`). Small commits.
- TypeScript strict (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `verbatimModuleSyntax`); no dead code or debug logs.
- Exact dependency versions (no `^`/`~`); pin Docker images and GitHub Actions (commit SHA).
- UI copy in es-CL. Money is integer CLP, formatted with `Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP' })`.

## Security

- No secrets in code. `.env` is git-ignored; document every variable in `.env.example` with placeholders only.
- Validate all input on the server (zod). Parameterized queries only. Authorize per resource.
- Hash passwords with argon2.
- No sensitive data in logs or URLs.

## Phases (GitHub issues)

1. #1 Monorepo scaffold, compose and CI.
2. #2 BFF auth, sessions, roles and ledger proxy.
3. #3 Ledger webhook, rules engine and alerts.
4. #4 Web design system, app shell, login and role navigation.
5. #5 Web alerts queue, case detail and resolution.
6. #6 Web account view, four-eyes reversals and dashboard.
7. #7 Tests, MSW demo mode and fraud simulator.
8. #8 ADRs, bilingual README and AI usage docs.
