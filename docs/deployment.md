# Deployment

The app currently targets **Cloudflare Workers** with **D1** (database) and **R2** (uploads),
built by `@opennextjs/cloudflare`. The five-project Supabase schema and Edge Functions are present
in the repository, but the application data layer has **not** completed its D1-to-Supabase cutover.
Do not remove the D1/R2 bindings or deploy the Supabase architecture until that migration is
implemented and verified.

Production resources are already provisioned in the intended Cloudflare account:

- Account ID: `c3a62b776b162e2bb6653d458b66527a`
- D1: `tmt-official-prod` (`9bbc0c8a-b38d-4e24-9f2a-e94e5b21b3ff`)
- R2: `tmt-official-prod-files`

The root `wrangler.jsonc` is the production Worker configuration. Keep
`wrangler.dev.jsonc` isolated for local development. Do not create duplicate production
resources or change DNS as part of configuration work.

---

## 1. Build verification

```bash
npm ci
npm run typecheck
npm run build
npm run cf:build
```

The local Cloudflare build uses `wrangler.dev.jsonc`. The production-config build is:

```bash
npm run cf:build:prod
```

Building does not deploy the Worker or execute remote database migrations.

---

## 2. Production configuration review

Before any future deployment, verify the root `wrangler.jsonc` contains:

- Worker name: `tmt-official-prod`
- Account ID: `c3a62b776b162e2bb6653d458b66527a`
- D1 binding: `DB` → `tmt-official-prod`
- R2 binding: `FILES` → `tmt-official-prod-files`
- Static assets binding: `ASSETS` → `.open-next/assets`

The production configuration intentionally does not declare a custom domain, route, or DNS record.
Those must be configured separately only after explicit authorization.

Do not run `wrangler d1 create` or `wrangler r2 bucket create`: the production resources
already exist.

---

## 3. Database migrations

The production database schema has not been confirmed as applied. Before any future live
migration, review the migration files and take a backup. A remote migration is a production
data change and requires separate authorization.

For local development only:

```bash
npm run db:local
```

Never edit `src/db/migrations/0001_init.sql` after a database has been created from it.
Append new migration files instead.

---

## 4. Future deployment gate

Deployment is **not authorized by this configuration change**. Before deployment, separately
confirm all of the following:

1. Production build succeeds with `npm run cf:build:prod`.
2. Required Worker secrets and environment variables are configured securely in Cloudflare.
3. The production D1 schema and migration state are reviewed.
4. R2 access and private-file behavior are tested.
5. The intended hostname and DNS plan are explicitly approved.
6. Free-tier usage is checked; do not enable paid upgrades or automatic paid services.

Only after those checks and explicit deployment approval should a deployment command be run.

---

## 5. Operational notes

- **Uploads:** stored in R2 and streamed through `/api/files/[...path]`, which checks session and
  role. Keep the bucket private; screenshots and results must not be publicly exposed.
- **Sessions:** stored in D1; deleting a row revokes that device immediately. Password changes revoke
  every other session for the account.
- **Backups:** export D1 before schema changes and store backups securely. Do not expose backup
  files publicly.
- **First admin:** configure the required `SETUP_TOKEN` secret before using `/setup`. The route
  must become unavailable after the first account exists.
- **Demo data:** never run `scripts/seed.mjs` against production; it inserts demo tournaments and
  accounts.
- **Payments:** paused. Free matches only; do not enable or test payment flows in this MVP.

---

## 6. Post-deploy verification (future task)

After a separately authorized deployment, verify:

- `/` returns successfully with security headers.
- `/admin` redirects unauthenticated users to login.
- Database-backed pages render real D1 data, not hard-coded demo values.
- A free tournament can be created and registered for.
- Admin approval/rejection and capacity handling work correctly.
- Room credentials are visible only to approved participants.
- Result publication updates the leaderboard.
- Rejected or cancelled players can submit a fresh registration.
- Anonymous users cannot access private uploads.

Do not perform these production tests until deployment and test-account use are explicitly
approved.
