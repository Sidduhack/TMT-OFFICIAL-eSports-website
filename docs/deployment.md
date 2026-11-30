# Deployment

The app currently targets Cloudflare Workers with D1 (database) and R2 (uploads), built by `@opennextjs/cloudflare`. The five-project Supabase schema and Edge Functions are present in the repository, but the application data layer has not completed its D1-to-Supabase cutover. Do not remove the D1/R2 bindings or deploy the Supabase architecture until that migration is implemented and verified.

Production resources are already provisioned in the intended Cloudflare account:

- Account ID: `c3a62b776b162e2bb6653d458b66527a`
- D1: `tmt-official-prod` (`9bbc0c8a-b38d-4e24-9f2a-e94e5b21b3ff`)
- R2: `tmt-official-prod-files`

The root `wrangler.jsonc` is the production Worker configuration. Keep `wrangler.dev.jsonc` isolated for local development. Do not create duplicate production resources or change DNS as part of configuration work.

## Build verification

```bash
npm ci
npm run typecheck
npm run build
npm run cf:build
npm run cf:build:prod
```

Building does not deploy the Worker or execute remote database migrations.

## Database migrations

The production database schema has not been confirmed as applied. Review migration files and take a backup before any live migration. A remote migration is a production data change and requires separate authorization.

For local development:

```bash
npm run db:local
```

Never edit `0001_init.sql` after a database has been created from it. Append new migration files instead.

## Google Drive backup configuration

See [Google Drive backup setup](./google-drive-backups.md). The backup workflow is separate from live R2 uploads. It requires Google OAuth secrets, an encryption key, an ingestion token, a Cloudflare D1 export token, the new D1 migration, and three connected Drive accounts. Do not enable the weekly workflow until all setup and verification steps are complete.

## Future deployment gate

Deployment is not authorized by configuration or code changes alone. Before any deployment, separately confirm:

1. Production build succeeds with `npm run cf:build:prod`.
2. Required Worker secrets and environment variables are configured securely.
3. Production D1 schema and migration state are reviewed.
4. R2 access and private-file behavior are tested.
5. Intended hostname and DNS plan are explicitly approved.
6. Free-tier usage is checked; do not enable paid upgrades or automatic paid services.

Only after those checks and explicit deployment approval should a deployment command be run.

## Operational notes

- Uploads remain in private R2; payment screenshots and results must not be publicly exposed.
- Sessions are stored in D1; deleting a row revokes that device immediately.
- Backups are encrypted and stored in three independent Google Drive accounts; no automatic retention deletion is enabled.
- Configure the required `SETUP_TOKEN` before first-admin setup.
- Never run `scripts/seed.mjs` against production.
- Payments remain paused. Free matches only.

## Post-deploy verification (future task)

After a separately authorized deployment, verify the public site, admin authentication, tournament registration and approval, private room credentials, result publication, leaderboard updates, and private upload access. Do not perform production tests until deployment and test-account use are explicitly approved.
