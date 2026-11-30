# Deployment

The app targets **Cloudflare Workers** with **D1** (database) and **R2** (uploads) bindings, built by
`@opennextjs/cloudflare`. Any host that can run that adapter works; this guide covers Cloudflare
directly and Freebuff Sites, which provisions the bindings for you.

---

## 1. Build verification (always first)

```bash
npm ci
npm run typecheck
npm run build
```

Every database-backed route is `export const dynamic = "force-dynamic"`, so the production build
must never need a live database. If the build starts printing SQL errors, a page is missing that
export.

---

## 2. Manual deployment to your own Cloudflare account

### 2.1 Provision storage

```bash
npx wrangler login
npx wrangler d1 create tmt-official                 # note the database_id it prints
npx wrangler r2 bucket create tmt-official-files
```

Create `wrangler.jsonc` in the project root with the worker name, compatibility date and both
bindings (mirroring `wrangler.dev.jsonc`, but with the real `database_id`):

```jsonc
{
  "$schema": "node_modules/wrangler/config-schema.json",
  "name": "tmt-official",
  "main": ".open-next/worker.js",
  "compatibility_date": "2025-03-01",
  "compatibility_flags": ["nodejs_compat"],
  "assets": { "directory": ".open-next/assets", "binding": "ASSETS" },
  "d1_databases": [
    { "binding": "DB", "database_name": "tmt-official", "database_id": "<real-id>" }
  ],
  "r2_buckets": [
    { "binding": "FILES", "bucket_name": "tmt-official-files" }
  ]
}
```

### 2.2 Create the schema

```bash
npx wrangler d1 execute tmt-official --remote --file=./src/db/migrations/0001_init.sql
```

Confirm it applied:

```bash
npx wrangler d1 execute tmt-official --remote --command "SELECT name FROM sqlite_master WHERE type='table';"
```

### 2.3 Build and deploy

```bash
npm run cf:build        # opennextjs-cloudflare build
npx wrangler deploy
```

`npm run cf:preview` runs the built worker locally in workerd for a final smoke test.

### 2.4 First admin

Open `https://<your-domain>/setup` on the deployed site and create the Super Admin. The route is
reachable only while the `users` table is empty; setting a `SETUP_TOKEN` secret is strongly
recommended for the window between deploy and first login:

```bash
npx wrangler secret put SETUP_TOKEN
```

After the first account exists, `/setup` returns 404 — no default admin, no seeded production
password.

---

## 3. Deployment on Freebuff Sites

1. `sites_create` a project, then `sites_add_storage` with kind `d1` and binding name `DB`, and kind
   `r2` with binding name `FILES`, for the environment you are deploying (`preview` first).
2. `sites_prepare_next` builds the project and returns a `manifestPath`.
3. `sites_deploy` with that manifest and a fresh `requestId`.
4. Add secrets through Sites → Secrets (`SETUP_TOKEN`, optional `RESEND_API_KEY`, `APP_URL`).
   Secrets never belong in the repository or in chat.
5. Initialise the database. A platform-provisioned D1 has no shell access, so the schema is applied
   by the app itself once:

   ```bash
   curl -s https://<site-origin>/api/bootstrap          # {"initialised":false}
   curl -s -X POST https://<site-origin>/api/bootstrap  # {"ok":true,"applied":true,...}
   ```

   The endpoint runs `src/db/migrations/0001_init.sql` (bundled as `src/lib/schema-statements.ts`),
   every statement uses `CREATE ... IF NOT EXISTS`, so it is safe to retry, and it becomes a no-op
   as soon as the `users` table exists. It never inserts rows, accounts or passwords. After editing
   the migration, regenerate the bundle with `node scripts/emit-schema.mjs`.
   On a database you own, `npx wrangler d1 execute <db-name> --remote --file=...` still works.
6. Visit `/setup` on the deployed origin to create the first Super Admin.

The platform injects `DB` and `FILES` bindings; do not hard-code credentials. Preview and production
environments keep separate data.

---

## 4. Operational notes

- **Migrations:** append new files under `src/db/migrations/` and apply them with
  `wrangler d1 execute ... --remote --file=...`. Never edit `0001_init.sql` after a database has been
  created from it.
- **Uploads:** stored in R2 and streamed through `/api/files/[...path]`, which checks session and
  role. Do not make the bucket public — keep screenshots private.
- **Sessions:** stored in D1; deleting a row revokes that device immediately. Password changes revoke
  every other session for the account.
- **Rate limits:** `rate_limits` rows are pruned opportunistically; no cron trigger is required.
- **Backups:** `wrangler d1 export <name> --remote --output=backup.sql` before schema changes.
- **Custom domain:** add it in the Cloudflare dashboard, then verify `/setup` self-disabled, the
  security headers in `next.config.ts` are present (`curl -I`) and a payment screenshot returns `403`
  for anonymous requests.
- **Never** run `scripts/seed.mjs` against production; it inserts demo tournaments and accounts.

---

## 5. Post-deploy verification

```bash
curl -I https://<domain>/            # 200 + security headers
curl -I https://<domain>/admin       # 307 -> /login?next=/admin
curl -s https://<domain>/leaderboard | grep -c "All-time"   # page renders from D1
```

Then, signed in as Super Admin: create a tournament, register a throwaway player, submit a test
payment proof, approve it in `/admin/payments`, publish a room, reveal the credentials as that
player, publish results, and check `/leaderboard` reflects them. Every one of those steps must hit the
database — if anything shows a hard-coded number, it is a bug, not a demo.
