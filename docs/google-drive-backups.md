# Google Drive backups

## Design

Cloudflare R2 remains the live application file store. Google Drive is a separate backup/archive layer with three independent user-owned accounts:

- `primary`: first copy
- `secondary`: second independent copy
- `archive`: third independent copy

A weekly GitHub Actions workflow exports the complete production D1 database, compresses the SQL dump, and sends it to the application's private backup-ingestion endpoint. The runner encrypts the compressed archive with AES-256-GCM before sending it to the application. The application does not receive plaintext SQL; it verifies the archive header and uploads the encrypted bytes to all three connected Google Drive accounts using Drive API resumable uploads.

The full D1 export covers identity, tournament, payment, content, and audit tables in one consistent SQL archive. It is not a set of separate partial database exports.

No automatic retention deletion is enabled. Remove old copies manually only after verifying newer backups and keeping a separate recovery copy.

## Required secrets

### Cloudflare Worker secrets

- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `GOOGLE_REDIRECT_URI` — exact callback URL, e.g. `https://ff.tmtofficial.in/api/admin/storage/callback`
- `GOOGLE_TOKEN_ENCRYPTION_KEY` — 32 random bytes, encoded as 64 hexadecimal characters or base64
- `BACKUP_INGEST_TOKEN` — long random bearer token

Generate keys locally; never paste them into ChatGPT or commit them:

```bash
openssl rand -hex 32
openssl rand -hex 48
```

Use the first value for `GOOGLE_TOKEN_ENCRYPTION_KEY` and the second for `BACKUP_INGEST_TOKEN`. Generate a separate 32-byte `BACKUP_ARCHIVE_ENCRYPTION_KEY` and store it only as a GitHub Actions secret. Configure Worker values with Wrangler secrets. Do not use either key as a public environment variable.

### GitHub Actions secrets

- `CLOUDFLARE_API_TOKEN` — scoped to the production account and D1 database export permissions required by Wrangler
- `BACKUP_INGEST_URL` — full URL to `/api/internal/backups/ingest`
- `BACKUP_INGEST_TOKEN` — same value as the Worker secret
- `BACKUP_ARCHIVE_ENCRYPTION_KEY` — 32-byte archive encryption key (same value used by the restore script)

The workflow runs Sundays at 03:00 UTC and can also be started manually from GitHub Actions. GitHub scheduled workflows run only from the repository's default branch; merge this workflow to the default branch only after review and approval.

## Google OAuth setup

1. Create an OAuth 2.0 Web application in Google Cloud Console.
2. Enable Google Drive API.
3. Add the exact callback URL from `GOOGLE_REDIRECT_URI` to Authorized redirect URIs.
4. Configure the OAuth client ID and secret as Worker secrets.
5. Open `/admin/storage` as an Admin or Super Admin.
6. Connect each account to its fixed slot (primary, secondary, archive).
7. The app requests offline access and the `drive.file` scope. If the Google OAuth consent screen is External and left in Testing mode, Google expires refresh tokens after 7 days for Drive scopes. Move the OAuth app to an appropriate production publishing status before relying on unattended weekly backups; Google may require verification depending on the requested scopes and app configuration. See [Google's refresh-token rules](https://developers.google.com/identity/protocols/oauth2#expiration) and [production-readiness guidance](https://developers.google.com/identity/protocols/oauth2/production-readiness/overview). It creates a dedicated `TMT OFFICIAL Backups` folder in each account.
8. Each slot must use a different Google account. The callback rejects an account already assigned to another slot.

OAuth refresh tokens are encrypted in D1 using AES-256-GCM. They are never returned to the browser.

The token-encryption key and archive-encryption key are different secrets. Keep offline recovery copies of both. Losing the archive key makes existing encrypted backups unrecoverable; losing the token key requires reconnecting all Drive accounts.

## Database migration

For local development:

```bash
npm run db:local
```

For production, do not run the migration until separately approved. After approval and a verified pre-migration backup:

```bash
npx wrangler d1 execute tmt-official-prod --remote --file=./src/db/migrations/0002_google_drive_backups.sql --config=./wrangler.jsonc
```

## Restore

Download a `.tmtenc` file from any connected Drive. On a trusted machine, set `BACKUP_ARCHIVE_ENCRYPTION_KEY` and run:

```bash
node scripts/decrypt-backup.mjs downloaded-backup.tmtenc restored.sql
```

Inspect the SQL file and restore to a separate test D1 database first. A production restore overwrites live data and requires separate explicit approval. Never run a restore against production as part of routine testing.

## Limits and operational notes

- The ingestion endpoint accepts encrypted archives up to 40 MiB. Increase this only after reviewing Cloudflare request limits and memory usage.
- D1 export can temporarily make the database unavailable while an export is in progress; schedule backups during low traffic.
- All three Drive destinations must upload successfully for a run to be marked successful. Partial uploads are recorded and must be repaired.
- Uploaded size and the encrypted archive SHA-256 are verified and recorded in D1.
- Drive account quotas are independent and must be monitored. No unlimited-storage assumption is made.
- The workflow is not active until the database migration, OAuth secrets, all three Drive connections, and GitHub Actions secrets are configured.
