# AGENTS.md

Conventions for AI agents working in this repo (a Planeward App template). Apps run inside a Planeward workspace as the staff dashboard (`/dashboard`) and inside its community as the member experience (`/experience`); they don't need Community.

## Layout

- `apps/tanstack-cloudflare` (port 3010): the template app, TanStack Start on Cloudflare Workers via `@cloudflare/vite-plugin` (`wrangler.jsonc`, `cf:*` scripts). It owns its database: Drizzle schema, per-request `getDb()` (keyed on `getRequest()`) and env in `src/db`, migrations in `drizzle/`, local Postgres in `compose.yml`. Its env lives in `apps/tanstack-cloudflare/.env` (there is no root `.env`).
- New apps (`apps/<name>`) start as copies of `apps/tanstack-cloudflare` and share no app code with it. Shared code goes in `packages/`.
- Each folder in `apps/` is a separate Planeward app; nothing app-specific belongs at the repo root. Adding one: `docs/adding-an-app.md`.
- `packages/planeward`: `@repo/planeward` (`/client`, `/server`, `/env`).
- `packages/ui`: `@repo/ui` (shadcn/ui + Tailwind v4).
- `packages/{typescript,eslint,prettier}-config`: shared configs.

Internal packages are named `@repo/*` and are JIT TypeScript: they export `src/*.ts` directly and Vite compiles them from source. None has a build step; turbo `typecheck`, `lint` and `test` depend on `^build` as a transit node, so cached runs still see changes in internal dependencies. Workspace deps use `workspace:*`; shared versions live in the `catalog:` in `pnpm-workspace.yaml`. The public SDK, `@planeward/sdk`, comes from npm; its source is https://github.com/planeward/sdk.

Local development leads with the emulator: `pnpm dev:emulator` runs the `planeward` CLI from npm (a dev dependency of each app; source https://github.com/planeward/cli), which reads `apps/tanstack-cloudflare/planeward.json`, serves a mock Planeward host, API and webhooks on `http://127.0.0.1:4605`, and starts `vite dev` with local `PLANEWARD_*` values that override `.env`. Each app has its own emulator port (`pnpm --filter @repo/<name> dev:emulator`). Keep each manifest's `scopes` in step with what the app calls, its `dev.command`/`dev.url` in step with the `dev` script, and its `dev.grants` keys in step with `src/lib/permissions.ts`. `pnpm dev` runs each app with its own `.env` against hosted Planeward (localhost Experience/Dashboard URLs in the publisher's own workspace; webhooks need a public https URL) and must keep working without the emulator. Hosted and production steps live in `docs/going-live.md` and `docs/deploying-to-cloudflare.md`; don't repeat them elsewhere.

Docs: `docs/how-it-works.md` (architecture), `docs/going-live.md` (hosted Planeward, webhooks, dev vs production apps), `docs/adding-an-app.md`, `docs/deploying-to-cloudflare.md`. Platform behavior (token claims, scopes, endpoints, webhook events) is documented at https://docs.planeward.com/docs/apps; check it before assuming an API.

## Commands

```bash
pnpm dev:emulator        # apps/tanstack-cloudflare in the local emulator (no account or tunnel)
pnpm dev                 # all dev servers, using each app's .env
pnpm build               # build everything
pnpm typecheck
pnpm lint
pnpm test
pnpm format:check        # or format:write
pnpm db:up               # start each app's Postgres (docker compose)
pnpm db:generate         # after schema changes
pnpm db:migrate
pnpm --filter <pkg> <script>
pnpm --filter @repo/tanstack-cloudflare preview    # built Worker in workerd (reads .dev.vars)
pnpm --filter @repo/tanstack-cloudflare cf:deploy  # wrangler deploy
```

After editing files, run Prettier on the changed paths: `pnpm exec prettier --write <paths>`.

## Rules

- **Every API route calls `requireViewer(request)`** from `@/lib/planeward` first (`{ role: "admin" }` for staff-only routes). Return its `response` when `ok` is false.
- **Every write route checks a permission** with `requireViewer(request, { permission: "<key>" })`, not just a valid viewer. Declare the key in `src/lib/permissions.ts` (served publicly at `/.well-known/planeward-permissions`): community keys for experience routes, dashboard keys for dashboard routes (keep `role: "admin"` there too). Admins get no keys automatically. Hide UI with `can(useViewerClaims(), key)` from `@repo/planeward/client`, but never rely on it.
- **Scope data by claims only.** `installationId`, `channelId` and the author (`sub`) come from the verified viewer, never from the request body, query or headers. The one deliberate exception is an admin choosing a _target_ channel (`/api/announce`): the installation still comes from the claims, and Planeward enforces which channels the app may post to.
- Use `planewardForViewer(viewer)` (also from `@/lib/planeward`) for Planeward API calls, and `planewardForInstallation(envelope.installationId)` inside webhook handlers; never build a client from a client-supplied installation id.
- Webhooks go through `handlePlanewardWebhook`; do not process a payload before signature verification.
- Secrets (`PLANEWARD_APP_SECRET`, `PLANEWARD_WEBHOOK_SECRET`) are server-only. Read env through `@repo/planeward/env` (and `DATABASE_URL` through `@/db/env`), not `process.env` in app code (exception: `src/lib/env-status.ts` in each app, which only reports set/unset for the setup page).
- Do not add `X-Frame-Options` or rely on cookies: the app runs in a cross-origin iframe.
- **Never hold a database client in module scope.** Call `getDb()` inside the request; a Worker can't reuse a connection opened by another request.
- **Each app owns its database.** `@repo/planeward` must not import a database; it gets storage through `createPlanewardServer(store)`, which each app calls in `src/lib/planeward.ts`.
- **Schema changes:** edit `src/db/schema.ts` in each app, then `pnpm db:generate` to create the migrations. Never hand-edit generated migrations.

## TanStack Start

- Pages and API routes live in `src/routes` (`[.]well-known/` escapes the dot for `/.well-known/...`). API routes are `createFileRoute("/api/...")({ server: { handlers: { GET, POST } } })` wrapping plain `(request: Request) => Response` functions.
- `src/routeTree.gen.ts` is generated by `vite dev` / `vite build` and committed so `tsc` works in CI. Never edit it by hand.
- Code that needs env or request headers for a page runs in a `createServerFn` called from the route's `loader` (see `src/routes/index.tsx`); a loader alone also runs in the browser on client navigation.
- `vite.config.ts` denies `@repo/planeward/server` and `@repo/planeward/env` in the client build (`importProtection`). Keep it.
- Vite's `server.allowedHosts` blocks every unlisted host, so a tunnel to the dev server needs `ALLOWED_DEV_ORIGINS`, even for webhooks only.
- Each app's `dev` sets `CLOUDFLARE_INCLUDE_PROCESS_ENV=true` so the emulator's `PLANEWARD_*` reach workerd; keep it in step with `planeward.json`.

## Turborepo

Turbo config and CLI behavior vary by version. Read `docs/README.md` in the installed `turbo` package (`node -p "require.resolve('turbo/package.json')"`) and the relevant pages before changing `turbo.json`.
