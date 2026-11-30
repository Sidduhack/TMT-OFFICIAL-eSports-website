# Deployment

The app currently targets **Cloudflare Workers** with **D1** (database) and **R2** (uploads)
bindings, built by `@opennextjs/cloudflare`. This guide covers direct deployment to your own
Cloudflare account only. The five-project Supabase schema and Edge Functions are present in the
repository, but the application data layer has **not** completed its D1-to-Supabase cutover.
Do not remove the D1/R2 bindings or deploy the Supabase architecture until that migration is
implemented and verified.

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
reachable only while the `users` table is empty. Configure the required `SETUP_TOKEN` secret
before opening the setup page:

```bash
npx wrangler secret put SETUP_TOKEN
```

After the first account exists, `/setup` returns 404 — no default admin, no seeded production
password.

---

## 3. Operational notes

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
  security headers in `next.config.ts` are present (`curl -I`) and private upload URLs return `403`
  for anonymous requests.
- **Never** run `scripts/seed.mjs` against production; it inserts demo tournaments and accounts.

---

## 4. Post-deploy verification

```bash
curl -I https://<domain>/            # 200 + security headers
curl -I https://<domain>/admin       # 307 -> /login?next=/admin
curl -s https://<domain>/leaderboard | grep -c "All-time"   # page renders from D1
```

Then, signed in as Super Admin: create a free tournament, register a throwaway player, approve or
reject the request from the tournament admin page, publish a room, verify that only an approved
participant can reveal credentials, enter and publish results, and check `/leaderboard` reflects
them. Also verify a rejected or cancelled player can submit a fresh registration. Every step must
hit the database — if anything shows a hard-coded number, it is a bug, not a demo. Payments are
paused and must not be tested or enabled in this MVP.
