# Adding an app

Every folder in `apps/` is a separate Planeward app with its own Planeward credentials, database, ports and Worker (see [How it works](how-it-works.md#one-app-one-of-everything)). To add one, copy `apps/tanstack-cloudflare` and give the copy its own values. The examples below copy it into `apps/courses`.

## 1. Copy the app

```bash
rsync -a --exclude node_modules --exclude .turbo --exclude .env \
  --exclude .dev.vars --exclude .wrangler --exclude .planeward \
  --exclude .tanstack --exclude dist apps/tanstack-cloudflare/ apps/courses/
```

This copies `.env.example` but not your `.env`, `.dev.vars` or the emulator state in `.planeward/`, so no credentials from the other app come along.

## 2. Give it its own values

These must be unique across apps:

| File             | Change                                                                                                                                    |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `package.json`   | `"name": "@repo/courses"`, a free port in `dev` (`--port 3011`), and a free emulator port in `dev:emulator` (`planeward dev --port 4606`) |
| `compose.yml`    | `name: planeward-app-courses`, and a free host port (`"5439:5432"`)                                                                       |
| `.env.example`   | The same host port in `DATABASE_URL` (`localhost:5439`)                                                                                   |
| `planeward.json` | `name`, `slug` (`courses`), the port in `dev.command` and `dev.url`, and `scopes`                                                         |
| `wrangler.jsonc` | `name` (`planeward-app-courses`)                                                                                                          |

The template uses port 3010, Postgres 5438 and emulator port 4605; count up from there.

## 3. Run it in the emulator

```bash
pnpm install                                # links the new workspace package
cp apps/courses/.env.example apps/courses/.env
pnpm db:up                                  # starts every app's Postgres
pnpm --filter @repo/courses db:migrate
pnpm --filter @repo/courses dev:emulator    # emulator on :4606, app on http://localhost:3011
```

The emulator reads the copy's own `planeward.json`, so it shows the new app with its own name, scopes and local credentials. Root `pnpm dev:emulator` runs `apps/tanstack-cloudflare` only.

Pass the copy's emulator port to `trigger` too: `pnpm --filter @repo/courses exec planeward trigger app.installed --port 4606`. With unique emulator ports, several apps' emulators can run at once.

`pnpm dev` runs all apps at once without the emulator, each on its own port.

## 4. Connect it to Planeward

Each app needs its own Planeward app. A viewer token issued to one app is rejected by the others.

Follow [Going live](going-live.md#test-in-your-own-workspace) with the new port: register `http://localhost:3011/experience` and `http://localhost:3011/dashboard`, put the credentials in `apps/courses/.env`, and run `pnpm --filter @repo/courses dev`. The setup page at `http://localhost:3011/` lists the URLs and scopes. The Webhook URL needs a public `https` URL; a tunnel for it points at port 3011, and its hostname goes in `ALLOWED_DEV_ORIGINS` ([Webhooks](going-live.md#webhooks)).

## 5. Make it yours

The copy starts with the Board example: the experience page, `/api/posts` and the `posts` table.

- Replace them with your feature. Keep `requireViewer` and claims-derived ids in every route.
- Keep the `installations` and `webhook_deliveries` tables, which `src/lib/planeward.ts` needs.
- Edit `src/db/schema.ts`, then run `pnpm --filter @repo/courses db:generate` and `db:migrate`.
- The copy inherits `drizzle/0000_init.sql`. If you haven't migrated or deployed the new app yet, you can delete its `drizzle/` folder and run `db:generate` for a clean first migration instead.
- Request only the scopes the app uses. The scopes are listed in [API access](https://docs.planeward.com/docs/apps/api#scopes).
- Fill in a copy of [`for-communities.md`](for-communities.md) for the communities that install it.

## 6. Deploy it

Create a new Workers Builds project with root directory `apps/courses` and the Worker name from its `wrangler.jsonc`, and pair it with a production Planeward app of its own. See [Deploying to Cloudflare](deploying-to-cloudflare.md).

## Removing an app

1. Run `docker compose down -v` in its folder. This removes its local database.
2. Delete the folder, then run `pnpm install`.
3. Delete its Worker and its Planeward apps.
