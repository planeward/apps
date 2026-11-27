# How it works

A Planeward App is your own web app (here TanStack Start on Cloudflare Workers) that Planeward shows in an iframe: inside a workspace as the staff dashboard (`/dashboard`), and inside its community as the member experience in an app channel (`/experience`). This page covers how this repo is put together and how a request flows through it. For the platform side (tokens, scopes, webhook events), see the [Planeward docs](https://docs.planeward.com/docs/apps).

## The repo

```
apps/
  tanstack-cloudflare/    one Planeward app on Cloudflare Workers (copy it to add more)
    .env.example          this app's env; copy to .env
    compose.yml           this app's local Postgres
    drizzle.config.ts     drizzle-kit config; reads this app's .env
    drizzle/              generated migrations
    wrangler.jsonc        the Worker (name, entry, compatibility flags)
    vite.config.ts        TanStack Start + @cloudflare/vite-plugin (dev and build run in workerd)
    planeward.json        manifest for the local emulator (paths, scopes, dev command)
    src/db/               Drizzle schema, per-request getDb(), DATABASE_URL
    src/lib/planeward.ts  binds requireViewer and webhooks to this app's database
    src/lib/permissions.ts  the app's permissions, served at /.well-known/planeward-permissions
    src/routes/           setup page, /experience, /dashboard, API routes, the permissions route
packages/
  planeward/              @repo/planeward: React provider and hooks, server helpers
  ui/                     @repo/ui: shadcn/ui components and the Tailwind v4 theme
  *-config/               shared TypeScript, ESLint and Prettier configs
```

The iframe handshake, token verification, webhook verification and API client come from [`@planeward/sdk`](https://github.com/planeward/sdk) on npm. `@repo/planeward` wraps it for React.

## One app, one of everything

Each folder in `apps/` is a separate Planeward app. Nothing app-specific lives at the repo root, so apps never share credentials, data or deployments. To add one, see [Adding an app](adding-an-app.md).

`apps/tanstack-cloudflare` is the template: the Board example on TanStack Start, deployed as a Cloudflare Worker ([guide](deploying-to-cloudflare.md)). New apps start as copies of it.

| App                        | Port | Postgres | Emulator |
| -------------------------- | ---- | -------- | -------- |
| `apps/tanstack-cloudflare` | 3010 | 5438     | 4605     |
| `apps/threads`             | 3011 | 5439     | 4606     |
| `apps/leveling`            | 3012 | 5440     | 4607     |
| `apps/projects`            | 3013 | 5441     | 4608     |
| `apps/website-embed`       | 3014 | 5442     | 4609     |
| `apps/polls`               | 3015 | 5443     | 4610     |
| `apps/content`             | 3016 | 5444     | 4611     |
| `apps/youtube`             | 3017 | 5445     | 4612     |

A Worker can't reuse a connection across requests, so the app calls `getDb()` per request instead of importing a shared client.

| Per app (`apps/<name>`)                        | Why                                                                                               |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Planeward app (id, secrets, URLs)              | Viewer tokens are checked against one app id (`aud`); webhooks are signed with one secret per app |
| `.env` (local), the host's env vars (deployed) | Holds that app's id, secrets and `DATABASE_URL`                                                   |
| `compose.yml`                                  | Its own local Postgres, with its own Compose project `name`, host port and volume                 |
| `src/db`, `drizzle/`                           | Its own schema and migrations                                                                     |
| `src/lib/planeward.ts`                         | Passes its database to `createPlanewardServer`                                                    |
| Ports in `package.json` and `planeward.json`   | `pnpm dev` runs every app at once, so each needs its own app and emulator port                    |
| Worker (`wrangler.jsonc` `name`)               | Its own Worker and Workers Builds project, with `apps/<name>` as its root                         |

Shared code lives in `packages/`. `@repo/planeward` never imports a database. It gets storage through `createPlanewardServer(store)`, which each app calls once.

## Where things run

```mermaid
flowchart LR
  subgraph browser["Member's browser"]
    host["Planeward community page<br/>(host)"]
    frame["Your app UI<br/>(iframe)"]
  end

  subgraph yours["Your app (apps/<name>)"]
    server["API routes + webhook route<br/>requireViewer() · handlePlanewardWebhook()"]
    db[("Postgres<br/>src/db")]
  end

  pw["Planeward<br/>app.planeward.com<br/>JWKS · Community API · webhooks"]

  host <-->|"postMessage<br/>viewer token + theme"| frame
  frame -->|"Bearer viewer token"| server
  server --> db
  server -->|"verify token (JWKS)<br/>API calls (app secret)"| pw
  pw -->|"signed webhooks"| server
```

In production, "your app" is your deployed URL. In development it's `http://localhost:3010`, and Planeward is either the local emulator or hosted Planeward:

- **Emulator** (`pnpm dev:emulator`): `planeward dev` plays every Planeward part of the diagram on `http://127.0.0.1:4605` (see below).
- **Hosted Planeward, your own workspace** (`pnpm dev`): register `http://localhost:3010` Experience and Dashboard URLs. The member's browser loads the iframe from your machine, and token verification and API calls are outbound, so they work too. Only webhooks need a public `https` URL: run a tunnel for the webhook URL, or test webhooks in the emulator ([Going live](going-live.md#webhooks)).

## The local emulator

```mermaid
flowchart LR
  subgraph emulator["planeward dev (127.0.0.1:4605)"]
    hostui["Host UI<br/>viewer switcher · theme<br/>Activity · Requests · Webhooks"]
    api["Mock v1 API + JWKS<br/>scopes from planeward.json"]
    sender["Webhook sender"]
  end

  subgraph yours["vite dev in workerd (localhost:3010)"]
    frame["/experience · /dashboard<br/>(iframe)"]
    server["API routes + webhook route"]
    db[("Postgres")]
  end

  hostui <-->|"postMessage<br/>viewer token + theme"| frame
  frame -->|"Bearer viewer token"| server
  server --> db
  server -->|"verify token (JWKS)<br/>API calls (local secret)"| api
  sender -->|"signed webhooks"| server
```

`planeward dev` reads `apps/tanstack-cloudflare/planeward.json`, then starts the app's `dev.command` (`vite dev --port 3010` with `CLOUDFLARE_INCLUDE_PROCESS_ENV=true`, so process env reaches `workerd`) with `PLANEWARD_BASE_URL=http://127.0.0.1:4605` and local `PLANEWARD_APP_ID`, `PLANEWARD_APP_SECRET` and `PLANEWARD_WEBHOOK_SECRET`. Vite doesn't override process env from `.env`, so these win and the app's code runs unchanged: the same `requireViewer`, `planewardForViewer` and `handlePlanewardWebhook` paths as in production. The emulator enforces the manifest's `scopes` (a missing one is a 403 with `missingScope`) and keeps its state in `apps/tanstack-cloudflare/.planeward/`. Where it differs from production is listed in the [CLI's README](https://github.com/planeward/cli#where-it-diverges-from-production).

## One request, step by step

```mermaid
sequenceDiagram
  autonumber
  actor Member
  participant Host as Planeward page (host)
  participant App as Your app UI (iframe)
  participant Server as Your API routes
  participant PW as Planeward API + JWKS
  participant DB as Your Postgres

  Member->>Host: Open the app channel
  Host->>App: Load experience URL in an iframe
  App->>Host: postMessage planeward:app:ready
  Host->>PW: Mint viewer token (checks member can view the channel)
  PW-->>Host: JWT, 5 min, aud = your app ID
  Host->>App: postMessage planeward:app:token (token, view, channelId, theme)
  App->>Server: GET /api/posts (Authorization: Bearer token)
  Server->>PW: Verify signature with JWKS (cached)
  Server->>Server: Check aud, expiry, installation not uninstalled
  Server->>DB: Read posts WHERE installationId, channelId (from the token)
  DB-->>Server: Rows
  Server-->>App: JSON
  opt Admin action, e.g. Announce as the app
    Server->>PW: POST /api/v1/community/channels/{id}/messages (app secret)
  end
  Note over PW,Server: Separately, Planeward POSTs signed webhooks<br/>(app.installed, app.uninstalled, community.*)<br/>to /api/webhooks/planeward, which verifies, dedupes and stores them.
```

1. **Handshake.** The page loads in the iframe and `PlanewardProvider` does a `postMessage` handshake with the host. The host returns the context, theme and a short-lived **viewer token**, a JWT signed by Planeward with `aud` set to your app id. See [postMessage protocol](https://docs.planeward.com/docs/apps/protocol).
2. **Viewer token.** `useViewerFetch()` sends that token as `Authorization: Bearer <token>` on every call to your own API, and the SDK refreshes it before it expires. Cookies aren't used: browsers block them in cross-origin iframes. See [Identity token](https://docs.planeward.com/docs/apps/identity).
3. **`requireViewer`.** Every API route starts with `requireViewer(request)` from `@/lib/planeward` (`{ role: "admin" }` for staff-only routes, and `{ permission: "<key>" }` on every write; see [Permissions](#permissions)). It verifies the token against `PLANEWARD_BASE_URL` and `PLANEWARD_APP_ID`, rejects installations recorded as uninstalled, checks the role and permission, and returns the claims or a 401/403 response.
4. **Scoping.** `installationId`, `channelId` and the author (`sub`) come **only** from the verified claims. All data (for example the Board `posts`) is read and written by those ids, so one community can never see another's data.
5. **API calls.** `planewardForViewer(viewer)` builds a Planeward API client for the claims' installation, authenticated with `PLANEWARD_APP_SECRET`. What it can do depends on the scopes the installer approved. See [API access](https://docs.planeward.com/docs/apps/api).
6. **Webhooks.** `/api/webhooks/planeward` calls `handlePlanewardWebhook`. It verifies the signature on the raw body, dedupes on `x-planeward-delivery`, records installs and uninstalls, then calls your `onEvent` with an envelope typed as a union on `event` (`switch (envelope.event)` narrows `data`). The template's `onEvent` awards a "First post" badge on `community.message.created` and then sends the member a notification (`community.notifications.send`) whose `href` opens `/experience?celebrate=first-post` inside the community. If your handler throws, the delivery is released so Planeward's retry is processed again. See [App webhooks](https://docs.planeward.com/docs/apps/webhooks).

## Permissions

Apps declare their own permissions, and each workspace decides who gets them. The Board declares three in `src/lib/permissions.ts` with `definePermissions()` from `@planeward/sdk`:

| Key                | List      | Default | Checked by                                           |
| ------------------ | --------- | ------- | ---------------------------------------------------- |
| `posts.create`     | community | on      | `POST /api/posts`; the Board's composer              |
| `posts.delete_any` | community | off     | `DELETE /api/posts?id=…`; the Board's delete buttons |
| `announce.send`    | dashboard | off     | `POST /api/announce`; the dashboard's Announce card  |

```mermaid
flowchart LR
  app["Your app<br/>GET /.well-known/planeward-permissions"]
  pw["Planeward<br/>caches the declaration"]
  grants["Workspace grants<br/>role pages (dashboard keys)<br/>channel / category (community keys)"]
  token["Viewer token<br/>permissions: [...]"]
  route["Your API route<br/>requireViewer(request, { permission })"]

  app -->|"on install,<br/>Refresh permissions"| pw
  pw --> grants
  grants --> token
  token --> route
```

- **The endpoint.** `GET /.well-known/planeward-permissions` on the Experience URL's origin returns `{ "dashboard": [...], "community": [...] }`. Each entry is `{ key, name, description?, default: "on" | "off" }`, with a dotted lowercase `key` such as `posts.create`, and each list holds at most 25. The route, `src/routes/[.]well-known/planeward-permissions.ts` (`[.]` escapes the dot in TanStack's file routes), is public (no viewer token), JSON, and cacheable for 5 minutes. A 404 means the app declares none. `pnpm --filter @repo/<name> exec planeward permissions` checks the running app's declaration against Planeward's rules.
- **Planeward caches it.** It fetches the declaration when the app is installed and when staff press **Refresh permissions** on the workspace Apps page (`/workspaces/{id}/apps`), not on every request. Deploy a change, then refresh. Hosted Planeward can't reach localhost URLs, so it reads nothing from a localhost dev app ([Going live](going-live.md#permissions)).
- **Dashboard keys** are granted per workspace role: on or off on the workspace's role pages, starting from the declared default. The workspace owner has all of them. They arrive in dashboard tokens.
- **Community keys** are set **On**, **Unset** or **Off** on a community channel or category, for `@everyone`, each membership plan and each staff role. A key starts at its default, then `@everyone` applies, then the member's plans (any On beats Off), then their staff roles. They arrive in experience tokens.
- **Admins get nothing automatically.** A staff viewer holds only the keys their roles were given.
- **Checking a key.** The viewer token's `permissions` claim lists the granted keys. `requireViewer(request, { permission: "posts.create" })` answers 403 `Missing permission: posts.create` without it; `src/lib/planeward.ts` calls `createPlanewardServer<AppPermission>`, so the option only takes declared keys. In components, `can(useViewerClaims(), "posts.create")` from `@repo/planeward/client` hides what the viewer can't use. It reads the token without verifying it, so the route check is the one that counts.
- **In the emulator** the **Permissions** tab simulates a member, a member on a `dev.plans` plan, an admin or the dashboard, grants keys, and saves them to `dev.grants` in `planeward.json`. The manifest ships with a `vip` plan that can delete any post and dashboard staff who can announce. The emulator has no staff-role grants, so an admin resolves like `@everyone` there.

## Storage

`src/lib/planeward.ts` passes a small store to `createPlanewardServer`, backed by two tables in `src/db/schema.ts`:

| Store method         | Table                | Used for                                                                       |
| -------------------- | -------------------- | ------------------------------------------------------------------------------ |
| `isUninstalled`      | `installations`      | `requireViewer` cuts off tokens for an uninstalled installation right away     |
| `updateInstallation` | `installations`      | Records `app.installed` / `app.uninstalled`, serialized per installation       |
| `claimDelivery`      | `webhook_deliveries` | Skips a delivery that was already handled (Planeward retries with the same id) |
| `releaseDelivery`    | `webhook_deliveries` | Lets a failed delivery be processed again on retry                             |

Your own tables (like the Board's `posts` and the badge example's `first_posts`) sit next to them. After changing the schema, run `pnpm db:generate` to create a migration.

## Env and config

| Variable                   | Required | What it is                                                                   |
| -------------------------- | -------- | ---------------------------------------------------------------------------- |
| `PLANEWARD_APP_ID`         | Yes      | App id from the workspace **Apps** page; viewer tokens must have this `aud`  |
| `PLANEWARD_APP_SECRET`     | Yes      | App secret (`pwa_…`) for the Planeward API. Server only                      |
| `PLANEWARD_WEBHOOK_SECRET` | Yes      | Signing secret for `x-planeward-signature`. Server only                      |
| `DATABASE_URL`             | Yes      | This app's Postgres                                                          |
| `PLANEWARD_BASE_URL`       | No       | Defaults to `https://app.planeward.com`                                      |
| `ALLOWED_DEV_ORIGINS`      | Dev only | Tunnel hostname(s) when loading the app UI through a tunnel. Unset otherwise |

The values come from a different place locally and on Cloudflare:

|             | Local                                                                         | Cloudflare                                                                   |
| ----------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Values      | `apps/<name>/.env` (or `.dev.vars` for `preview`)                             | Worker secrets at runtime; build variables for the build                     |
| drizzle-kit | `drizzle.config.ts` loads `.env` when `DATABASE_URL` isn't already set        | Uses the `DATABASE_URL` build variable                                       |
| Turborepo   | Hashes `.env*` into `build`; passes the variables through to `dev` and `db:*` | Not involved: Workers Builds runs `pnpm build`, `db:migrate` and `cf:deploy` |
| Postgres    | `pnpm db:up` starts the app's `compose.yml`                                   | Your provider, through its pooled URL (or Hyperdrive)                        |

`pnpm dev:emulator` injects the four `PLANEWARD_*` variables, so locally it only needs `DATABASE_URL` from `.env`.

`vite build` doesn't evaluate server code, so a missing variable shows up on the first request, not at build time; the setup page lists what's unset.

## Local Postgres

Each app's `compose.yml` runs Postgres 18 under its own Compose project `name` (`planeward-app-tanstack-cloudflare` for the template), with its own volume and host port (5438 for the template, leaving 5432 for a Planeward checkout).

- `pnpm db:up` runs `docker compose up -d --wait` in every app and returns once each database is healthy. Use `pnpm --filter @repo/<name> db:up` for one app.
- `pnpm db:migrate` applies each app's migrations to its own database.
- To stop an app's database, run `docker compose down` in its folder. Add `-v` to delete its data too.
