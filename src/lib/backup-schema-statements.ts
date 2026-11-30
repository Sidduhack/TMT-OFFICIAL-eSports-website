// Additional schema applied by /api/bootstrap on a new, empty D1 database.
// Keep this in sync with src/db/migrations/0002_google_drive_backups.sql.
export const BACKUP_SCHEMA_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS google_drive_connections (
    id TEXT PRIMARY KEY,
    slot TEXT NOT NULL UNIQUE CHECK (slot IN ('primary','secondary','archive')),
    account_email TEXT NOT NULL,
    refresh_token_ciphertext TEXT NOT NULL,
    refresh_token_iv TEXT NOT NULL,
    folder_id TEXT,
    status TEXT NOT NULL DEFAULT 'connected' CHECK (status IN ('connected','error','disconnected')),
    last_verified_at TEXT,
    created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  "CREATE UNIQUE INDEX IF NOT EXISTS idx_drive_connections_account ON google_drive_connections(account_email)",
  `CREATE TABLE IF NOT EXISTS google_drive_oauth_states (
    state_hash TEXT PRIMARY KEY,
    slot TEXT NOT NULL CHECK (slot IN ('primary','secondary','archive')),
    created_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL
  )`,
  "CREATE INDEX IF NOT EXISTS idx_drive_oauth_expiry ON google_drive_oauth_states(expires_at)",
  `CREATE TABLE IF NOT EXISTS backup_runs (
    id TEXT PRIMARY KEY,
    filename TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('running','success','partial','failed')),
    trigger_source TEXT NOT NULL DEFAULT 'github_actions',
    compressed_size INTEGER NOT NULL DEFAULT 0,
    encrypted_size INTEGER NOT NULL DEFAULT 0,
    sha256 TEXT,
    destination_results TEXT NOT NULL DEFAULT '{}',
    error TEXT,
    started_at TEXT NOT NULL,
    completed_at TEXT,
    created_by TEXT REFERENCES users(id) ON DELETE SET NULL
  )`,
  "CREATE INDEX IF NOT EXISTS idx_backup_runs_started ON backup_runs(started_at DESC)"
];
