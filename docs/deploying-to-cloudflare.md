# Deploying to Cloudflare

Every app in `apps/` is a TanStack Start app on Cloudflare Workers, built with [`@cloudflare/vite-plugin`](https://developers.cloudflare.com/workers/vite-plugin/). This guide deploys `apps/tanstack-cloudflare`; a copy deploys the same way with its own folder and Worker name.

| File                   | What it does                                                                                                            |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `wrangler.jsonc`       | The Worker: its `name`, `main` (`@tanstack/react-start/server-entry`), `nodejs_compat` and preview URLs                 |
| `vite.config.ts`       | `cloudflare({ viteEnvironment: { name: "ssr" } })`: `vite dev` and the server build run in `workerd`                    |
| `src/db/client.ts`     | `getDb()` returns one Postgres client per request, keyed on `getRequest()`                                              |
| `package.json` scripts | `build` (`vite build` to `dist/`), `preview`, `cf:deploy` (`wrangler deploy`), `cf:upload` (`wrangler versions upload`) |

Cloudflare's Workers Builds builds and deploys it on every push.

## 1. Create the production Planeward app

Use a separate Planeward app for production, not your dev app with localhost URLs ([Going live](going-live.md)). A token issued for one app is rejected by the other.

1. On the workspace **Apps** page (sidebar **Apps** › **All apps** › **Create app**), create an app with your production domain: a custom domain, or `https://planeward-app-tanstack-cloudflare.<your-subdomain>.workers.dev`. If the domain changes later, edit the URLs from the app's menu (**Edit**).
   - Experience URL: `https://<domain>/experience`
   - Dashboard URL: `https://<domain>/dashboard`
   - Webhook URL: `https://<domain>/api/webhooks/planeward`
   - The scopes the app uses
2. Copy the app id, app secret and webhook secret. They are shown once.

## 2. Create a database

Use any Postgres the Worker can reach over the internet, and use its **pooled** connection string (for example Neon's pooled URL or Supabase's pooler). The Worker opens a connection per request, and a pooler keeps that cheap.

The other apps (`apps/threads`, `apps/leveling`, `apps/projects` and the rest) reach Postgres through a `HYPERDRIVE` binding instead. Their setup is in [Self-hosted Postgres through Hyperdrive](#self-hosted-postgres-through-hyperdrive).

## 3. Connect the repo with Workers Builds

1. In the Cloudflare dashboard, select **Workers & Pages › Create › Import a repository** and pick the repository.
2. Configure the build:

   | Setting                    | Value                               |
   | -------------------------- | ----------------------------------- |
   | Root directory             | `apps/tanstack-cloudflare`          |
   | Build command              | `pnpm build`                        |
   | Deploy command             | `pnpm db:migrate && pnpm cf:deploy` |
   | Non-production deploy      | `pnpm cf:upload`                    |
   | Build variable             | `NODE_VERSION` = `24`               |
   | Build variable             | `SKIP_ENV_VALIDATION` = `1`         |
   | Build variable (encrypted) | `DATABASE_URL` = from step 2        |

   The Worker name must match `name` in `wrangler.jsonc` (`planeward-app-tanstack-cloudflare`). `wrangler deploy` reads the config the build writes to `dist/server/wrangler.json`. The build doesn't see runtime secrets; `DATABASE_URL` is there for the migration.

3. Deploy once, then add the runtime values as **secrets** under the Worker's **Settings › Variables and Secrets**:

   | Secret                     | Value                                             |
   | -------------------------- | ------------------------------------------------- |
   | `PLANEWARD_APP_ID`         | From step 1                                       |
   | `PLANEWARD_APP_SECRET`     | From step 1                                       |
   | `PLANEWARD_WEBHOOK_SECRET` | From step 1                                       |
   | `DATABASE_URL`             | From step 2                                       |
   | `PLANEWARD_BASE_URL`       | Optional, defaults to `https://app.planeward.com` |

   Use secrets, not plain text variables: `wrangler deploy` keeps secrets but replaces dashboard variables with what `wrangler.jsonc` declares. You can also set them from a terminal with `pnpm --filter @repo/tanstack-cloudflare exec wrangler secret put <NAME>`.

4. To use a custom domain, add it under the Worker's **Settings › Domains & Routes**. Its zone must be on the same Cloudflare account.

## 4. Check and install

1. Open `https://<domain>/`. The setup page shows which variables are set and the URLs to register. Check that they match the Planeward app.
2. Check `https://<domain>/.well-known/planeward-permissions` answers with the app's permissions, then install the app from its install link. Community isn't required; to show the experience to members, add it to the community as a channel (see [Apps in your community](https://docs.planeward.com/docs/community/apps)). Grant its permissions as in [Going live](going-live.md#permissions).

## Deploys after that

| Branch     | Runs                                                        |
| ---------- | ----------------------------------------------------------- |
| Production | `pnpm build` → `pnpm db:migrate` → `pnpm cf:deploy`         |
| Any other  | `pnpm build` → `pnpm cf:upload` (preview URL, no migration) |

Secrets apply to new versions. After rotating one in Planeward, update the secret in Cloudflare; it takes effect on the next request.

## Test the Worker locally

`dev` already runs `vite dev` in `workerd`, with `CLOUDFLARE_INCLUDE_PROCESS_ENV=true` so the emulator's `PLANEWARD_*` values reach the Worker. To run the built Worker, put its variables in `apps/tanstack-cloudflare/.dev.vars`, then:

```bash
pnpm --filter @repo/tanstack-cloudflare build
pnpm --filter @repo/tanstack-cloudflare preview
```

## Notes

- **Never keep a database client in module scope.** Call `getDb()` inside the request. A client created in one request and reused in another fails on Workers.
- **Keep the app frameable.** Workers don't add `X-Frame-Options`. Don't add it, or a restrictive `frame-ancestors`, yourself. Don't put Cloudflare Access in front of a URL Planeward loads in its iframe or sends webhooks to.
- **Don't redirect the webhook URL.** Planeward treats a 3xx response as a failed delivery and doesn't retry it. Register the exact final URL (scheme, host, no trailing slash).
- **Preview URLs are public.** `preview_urls` in `wrangler.jsonc` gives each uploaded version its own `workers.dev` URL. Register only the production domain in Planeward; to try a change inside Planeward first, run it locally with your dev app ([Going live](going-live.md#test-in-your-own-workspace)).
- **One Worker per app.** A copy needs its own `name` in `wrangler.jsonc` and its own Workers Builds project ([Adding an app](adding-an-app.md)).

## Self-hosted Postgres through Hyperdrive

Every app except the template builds its client in `getDb()` from the `HYPERDRIVE` binding in `wrangler.jsonc` (`import { env } from "cloudflare:workers"`). Locally, the binding's `localConnectionString` points at the app's `compose.yml` Postgres. `DATABASE_URL` in `.env` is only for drizzle-kit.

In production, each app's database is its own Postgres container on Dokploy. Hyperdrive reaches it through a Cloudflare Tunnel at `<app>-db.planeward.com`, for example `leveling-db.planeward.com`. That's one level under the zone, so Cloudflare's free Universal SSL certificate covers it, which a two-level name like `leveling.db.planeward.com` isn't.

```mermaid
flowchart LR
  worker["Worker<br/>planeward-app-&lt;app&gt;"] --> hd["Hyperdrive<br/>(pooled, caching off)"]
  hd --> tunnel["Cloudflare Tunnel<br/>&lt;app&gt;-db.planeward.com"]
  tunnel --> cfd["cloudflared<br/>(on the Dokploy server)"]
  cfd -->|"localhost:&lt;port&gt;"| pg[("&lt;app&gt;-db<br/>postgres:18_tls")]
```

1. **Database (Dokploy).** Create a Compose service running `ghcr.io/zhyporium/postgres:18_tls`:
   - `POSTGRES_USER`, `POSTGRES_PASSWORD` and `POSTGRES_DB` are the app's own, for example all `leveling`, with a long random password.
   - `POSTGRES_SSL_CN` is `<app>-db.planeward.com`.
   - Publish the port on the server's loopback only, for example `127.0.0.1:15440:5432`. That way the tunnel can reach it and the internet can't.

   The image turns TLS on with a self-signed certificate it keeps in the volume, because Hyperdrive refuses plain-text connections.

   | App           | Host port |
   | ------------- | --------- |
   | leveling      | 15440     |
   | projects      | 15441     |
   | website-embed | 15442     |
   | polls         | 15443     |
   | content       | 15444     |
   | youtube       | 15445     |

2. **Tunnel.** Reuse the server's existing tunnel, the one whose other routes point at `localhost`, since `cloudflared` runs on the server itself. Under **Zero Trust › Networks › Tunnels**, add a **Published application route** for each app:
   - hostname `<app>-db.planeward.com`
   - service type **TCP**
   - URL `localhost:<host port>`
3. **Hyperdrive.** Go to **Storage & Databases › Hyperdrive › Create configuration › Private database**:
   - Pick the tunnel and the app's hostname, and let Hyperdrive create the Access application and service token automatically.
   - Enter the database name, user and password.
   - Turn **caching off**, because the apps read right after they write.
   - Put the configuration's id in the app's `hyperdrive` binding, replacing the placeholder.

   If Hyperdrive rejects the self-signed certificate, there are two fixes:
   - Upload the database's `/var/lib/postgresql/tls/server.crt` as a CA certificate and choose **Verify CA**.
   - Connect through **Workers VPC** instead, and select `server.crt` as the VPC Service's custom CA.

4. **Migrations in Workers Builds.** The build machines can't reach the database directly, so `scripts/migrate-through-tunnel.sh` opens the tunnel with an Access service token, runs the app's `pnpm db:migrate` against it, and then lets the deploy continue.

   **Service token (once).** Go to **Zero Trust › Access › Service Auth › Create service token**, name it for example `workers-builds`, and copy the client ID and secret.

   **Per app.** On the Access application Hyperdrive created for `<app>-db.planeward.com`, add a policy with action **Service Auth** that includes that token. Then set the app's Workers Builds project as below, where the values shown are leveling's:

   | Setting                    | Value                                                                                      |
   | -------------------------- | ------------------------------------------------------------------------------------------ |
   | Deploy command             | `bash ../../scripts/migrate-through-tunnel.sh && pnpm cf:deploy`                           |
   | Build variable             | `DB_TUNNEL_HOSTNAME` = `leveling-db.planeward.com`                                         |
   | Build variable (encrypted) | `DATABASE_URL` = `postgres://leveling:<password>@localhost:15440/leveling?sslmode=require` |
   | Build variable (encrypted) | `CF_ACCESS_CLIENT_ID` = the token's client ID                                              |
   | Build variable (encrypted) | `CF_ACCESS_CLIENT_SECRET` = the token's client secret                                      |

   `DATABASE_URL` points at `localhost`, because the script opens the tunnel on that port inside the build. Use `sslmode=require`, not `verify-full`: `localhost` isn't the certificate's name. Non-production deploys (`pnpm cf:upload`) don't migrate.

   **From your machine instead.** Allow your email on the same Access application, then run:

   ```bash
   cloudflared access tcp --hostname leveling-db.planeward.com --url localhost:15440
   DATABASE_URL="postgres://leveling:<password>@localhost:15440/leveling?sslmode=require" \
     pnpm --filter @repo/leveling db:migrate
   ```

See Cloudflare's [TanStack Start on Workers](https://developers.cloudflare.com/workers/framework-guides/web-apps/tanstack-start/), [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/) and [secrets](https://developers.cloudflare.com/workers/configuration/secrets/) docs for details.
