# TMT OFFICIAL — Infrastructure Audit

**Audit date:** 2026-11-30  
**Repository:** `Sidduhack/TMT-OFFICIAL-eSports-website`  
**Branch:** `cloudflare-direct-deployment`  
**Latest audited commit:** `b962750444a2251fb6e1c32516f4057c23207fc4`

## Supabase connectivity and project inventory

All five connected Supabase accounts were queried individually through the Supabase integration. Each returned one project with status `ACTIVE_HEALTHY`.

| Domain | Current project name | Project ref | Region | Status |
|---|---|---|---|---|
| Payments | `tmt-official-web-payments-db1` | `dopoqsniuzqszhdynkro` | Sydney (`ap-southeast-2`) | ACTIVE_HEALTHY |
| Identity | `tmt-official-web-identity-db2` | `wluqeblkuycxyovmsmmb` | Sydney (`ap-southeast-2`) | ACTIVE_HEALTHY |
| Tournaments | `tmt-official-web-tournaments-db3` | `cegsnzxjqxqbxpxwzjnt` | Tokyo (`ap-northeast-1`) | ACTIVE_HEALTHY |
| Content | `tmt-official-web-content-db4` | `bzvbcocxuzkywigykfnz` | Seoul (`ap-northeast-2`) | ACTIVE_HEALTHY |
| Audit | `tmt-official-web-auidt-db5` | `jwsuumahujizgxslldts` | Singapore (`ap-southeast-1`) | ACTIVE_HEALTHY |

### Naming correction pending

The Audit project currently contains the typo `auidt`. Intended display name:
`tmt-official-web-audit-db5`.

The available Supabase integration exposes no project-rename operation. No project was recreated, deleted, or otherwise modified to work around this limitation. Rename the existing project in Supabase Dashboard → Project Settings → General → Project name, then save. Keep the existing project ref; a display-name correction should not be treated as a database migration.

## Schema and data observations

Read-only table inspection confirmed the expected domain schemas are present in the connected projects. The inspected tables reported zero rows. This is a schema-presence check, not proof that all migrations are correctly tracked or that the application is using these databases.

## Security review — findings requiring remediation

Supabase Security Advisors reported the following issues during this audit:

- **Identity (DB2):** eight RLS-enabled tables without policies; `create_session` and `session_user` SECURITY DEFINER RPCs executable by `anon` and `authenticated`; mutable search path on `touch_updated_at`; leaked-password protection disabled.
- **Tournaments (DB3):** six RLS-enabled tables without policies; multiple SECURITY DEFINER RPCs exposed to `anon` and `authenticated`; mutable search path on `touch_updated_at`.
- **Content (DB4):** two RLS-enabled tables without policies; `public_settings` and `rls_auto_enable` SECURITY DEFINER RPCs exposed to `anon` and `authenticated`; mutable search path on `touch_updated_at`.

RLS-enabled tables with no policies may be intentional for service-role-only access, but the RPC execute grants must be reviewed function by function. Do not blindly revoke public access from intentionally public catalogue or leaderboard functions. Do not apply blanket policies.

The identity hardening SQL exists in the Git branch at
`supabase/migrations/identity/0002_harden_identity_functions.sql`, but this audit did not apply it to the live database. DB3 and DB4 RPC privileges also require a function-by-function review before remediation.

## Application integration status

The Next.js application still uses Cloudflare D1 through `src/lib/db.ts` and Cloudflare R2 for uploads. The five Supabase projects are not yet the application's active data backend. The D1-to-Supabase cutover remains incomplete.

No production deployment, DNS change, production migration, schema mutation, or data migration was performed during this audit.

## Git and CI status

- Working branch is five commits ahead of `main`, with no commits behind.
- Latest commit: `b962750444a2251fb6e1c32516f4057c23207fc4`.
- GitHub Actions CI run `46411249942` completed successfully for that exact commit. The workflow runs `npm ci`, `npm run typecheck`, and `npm run build`.
- `main` was not modified.

## Recommended implementation order

1. Rename the existing DB5 project in the Supabase Dashboard; preserve its project ref and data.
2. Review and harden exposed SECURITY DEFINER functions in DB2, DB3, and DB4. Prepare migrations in Git first; apply to live databases only after reviewing the exact SQL and obtaining deployment approval.
3. Complete the D1/R2-to-Supabase application data-layer migration, beginning with identity, then content, tournaments, payments, and audit.
4. Add integration tests for cross-project workflows, especially payment approval and its compensating action.
5. Configure and verify Cloudflare production resources and host routing only after the application cutover is complete.
