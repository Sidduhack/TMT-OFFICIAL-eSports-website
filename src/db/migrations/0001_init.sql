-- ===========================================================================
-- TMT OFFICIAL — initial database schema (SQLite / Cloudflare D1)
-- Applies cleanly on an empty database. Idempotent (IF NOT EXISTS).
-- Timestamps are ISO-8601 UTC strings; money is stored in whole rupees (INTEGER).
-- ===========================================================================

PRAGMA foreign_keys = ON;

-- ---------------------------------------------------------------------------
-- Accounts & identity
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id             TEXT PRIMARY KEY,
  email          TEXT NOT NULL UNIQUE,          -- always lower-cased by the app
  password_hash  TEXT NOT NULL,                 -- PBKDF2-SHA256, never plaintext
  full_name      TEXT NOT NULL,
  phone          TEXT,
  role           TEXT NOT NULL DEFAULT 'player'
                 CHECK (role IN ('player','tournament_manager','payment_manager','admin','super_admin')),
  status         TEXT NOT NULL DEFAULT 'active'
                 CHECK (status IN ('active','suspended')),
  last_login_at  TEXT,
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_status ON users(status);

CREATE TABLE IF NOT EXISTS player_profiles (
  user_id        TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  free_fire_name TEXT,
  free_fire_uid  TEXT,
  discord_tag    TEXT,
  state          TEXT,
  bio            TEXT,
  avatar_url     TEXT,
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_ff_uid
  ON player_profiles(free_fire_uid) WHERE free_fire_uid IS NOT NULL;

-- Grants history for elevated roles (users.role stays the authoritative value).
CREATE TABLE IF NOT EXISTS admin_roles (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role       TEXT NOT NULL
             CHECK (role IN ('tournament_manager','payment_manager','admin','super_admin')),
  granted_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  revoked_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_admin_roles_user ON admin_roles(user_id);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,                  -- SHA-256 of the cookie token
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,                  -- unix seconds
  expires_at INTEGER NOT NULL,
  ip         TEXT,
  user_agent TEXT
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at INTEGER NOT NULL,
  used_at    TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_reset_user ON password_reset_tokens(user_id);

-- ---------------------------------------------------------------------------
-- Tournaments
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tournaments (
  id                    TEXT PRIMARY KEY,
  slug                  TEXT NOT NULL UNIQUE,
  title                 TEXT NOT NULL,
  description           TEXT NOT NULL DEFAULT '',
  banner_url            TEXT,
  game_mode             TEXT NOT NULL CHECK (game_mode IN ('solo','duo','squad')),
  map_selection         TEXT,
  match_date            TEXT NOT NULL,          -- YYYY-MM-DD
  match_time            TEXT NOT NULL,          -- HH:MM (IST)
  registration_deadline TEXT NOT NULL,          -- ISO timestamp
  entry_fee             INTEGER NOT NULL DEFAULT 0 CHECK (entry_fee >= 0),
  prize_pool            INTEGER NOT NULL DEFAULT 0 CHECK (prize_pool >= 0),
  max_slots             INTEGER NOT NULL CHECK (max_slots > 0),
  status                TEXT NOT NULL DEFAULT 'draft'
                        CHECK (status IN ('draft','upcoming','registration_open','full','live','completed','cancelled')),
  rules                 TEXT NOT NULL DEFAULT '',
  is_featured           INTEGER NOT NULL DEFAULT 0 CHECK (is_featured IN (0,1)),
  created_by            TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at            TEXT NOT NULL,
  updated_at            TEXT NOT NULL,
  archived_at           TEXT
);
CREATE INDEX IF NOT EXISTS idx_tournaments_status ON tournaments(status);
CREATE INDEX IF NOT EXISTS idx_tournaments_date ON tournaments(match_date);
CREATE INDEX IF NOT EXISTS idx_tournaments_mode ON tournaments(game_mode);

CREATE TABLE IF NOT EXISTS teams (
  id            TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  name          TEXT NOT NULL,
  tag           TEXT,
  leader_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_teams_unique_name ON teams(tournament_id, name);
CREATE INDEX IF NOT EXISTS idx_teams_tournament ON teams(tournament_id);
CREATE INDEX IF NOT EXISTS idx_teams_leader ON teams(leader_id);

CREATE TABLE IF NOT EXISTS team_members (
  id          TEXT PRIMARY KEY,
  team_id     TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  member_role TEXT NOT NULL DEFAULT 'member' CHECK (member_role IN ('leader','member')),
  joined_at   TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_team_members_unique ON team_members(team_id, user_id);
CREATE INDEX IF NOT EXISTS idx_team_members_user ON team_members(user_id);

CREATE TABLE IF NOT EXISTS team_invitations (
  id              TEXT PRIMARY KEY,
  team_id         TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  invited_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  invited_by      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status          TEXT NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending','accepted','rejected','cancelled')),
  created_at      TEXT NOT NULL,
  responded_at    TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_invites_unique
  ON team_invitations(team_id, invited_user_id) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_invites_user ON team_invitations(invited_user_id, status);

CREATE TABLE IF NOT EXISTS tournament_registrations (
  id            TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,  -- solo player or team captain
  team_id       TEXT REFERENCES teams(id) ON DELETE CASCADE,
  status        TEXT NOT NULL DEFAULT 'pending_payment'
                CHECK (status IN ('pending_payment','under_review','confirmed','rejected','cancelled')),
  slot_no       INTEGER,
  notes         TEXT,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_reg_user_unique
  ON tournament_registrations(tournament_id, user_id);
CREATE INDEX IF NOT EXISTS idx_reg_tournament ON tournament_registrations(tournament_id, status);
CREATE INDEX IF NOT EXISTS idx_reg_user ON tournament_registrations(user_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_reg_team_unique
  ON tournament_registrations(team_id)
  WHERE team_id IS NOT NULL AND status IN ('pending_payment','under_review','confirmed');

CREATE TABLE IF NOT EXISTS payments (
  id              TEXT PRIMARY KEY,
  registration_id TEXT NOT NULL REFERENCES tournament_registrations(id) ON DELETE CASCADE,
  user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount          INTEGER NOT NULL CHECK (amount >= 0),
  method          TEXT NOT NULL DEFAULT 'upi',
  reference       TEXT NOT NULL,
  screenshot_url  TEXT,
  status          TEXT NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending','under_review','approved','rejected','refunded')),
  admin_note      TEXT,
  reviewed_by     TEXT REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at     TEXT,
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(status);
CREATE INDEX IF NOT EXISTS idx_payments_reg ON payments(registration_id);
CREATE INDEX IF NOT EXISTS idx_payments_user ON payments(user_id);

CREATE TABLE IF NOT EXISTS match_rooms (
  id            TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL UNIQUE REFERENCES tournaments(id) ON DELETE CASCADE,
  room_code     TEXT,
  room_password TEXT,
  instructions  TEXT,
  published     INTEGER NOT NULL DEFAULT 0 CHECK (published IN (0,1)),
  published_at  TEXT,
  updated_by    TEXT REFERENCES users(id) ON DELETE SET NULL,
  updated_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS match_results (
  id                TEXT PRIMARY KEY,
  tournament_id     TEXT NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  registration_id   TEXT NOT NULL REFERENCES tournament_registrations(id) ON DELETE CASCADE,
  team_id           TEXT REFERENCES teams(id) ON DELETE SET NULL,
  user_id           TEXT REFERENCES users(id) ON DELETE SET NULL,
  display_name      TEXT NOT NULL,
  kills             INTEGER NOT NULL DEFAULT 0 CHECK (kills >= 0),
  placement         INTEGER NOT NULL DEFAULT 0 CHECK (placement >= 0),
  placement_points  INTEGER NOT NULL DEFAULT 0 CHECK (placement_points >= 0),
  total_points      INTEGER NOT NULL DEFAULT 0,
  screenshot_url    TEXT,
  published         INTEGER NOT NULL DEFAULT 0 CHECK (published IN (0,1)),
  created_by        TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at        TEXT NOT NULL,
  updated_at        TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_results_reg ON match_results(registration_id);
CREATE INDEX IF NOT EXISTS idx_results_tournament ON match_results(tournament_id, published);

CREATE TABLE IF NOT EXISTS leaderboard_entries (
  id               TEXT PRIMARY KEY,
  user_id          TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tournament_id    TEXT NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  result_id        TEXT NOT NULL REFERENCES match_results(id) ON DELETE CASCADE,
  team_name        TEXT,
  kills            INTEGER NOT NULL DEFAULT 0,
  placement_points INTEGER NOT NULL DEFAULT 0,
  total_points     INTEGER NOT NULL DEFAULT 0,
  period_day       TEXT NOT NULL,               -- YYYY-MM-DD (match date)
  recorded_at      TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_lb_result_user ON leaderboard_entries(result_id, user_id);
CREATE INDEX IF NOT EXISTS idx_lb_period ON leaderboard_entries(period_day);
CREATE INDEX IF NOT EXISTS idx_lb_user ON leaderboard_entries(user_id);

-- ---------------------------------------------------------------------------
-- Communication & content
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notifications (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title      TEXT NOT NULL,
  body       TEXT NOT NULL DEFAULT '',
  type       TEXT NOT NULL DEFAULT 'info'
             CHECK (type IN ('info','success','warning','error')),
  link       TEXT,
  read_at    TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS homepage_banners (
  id          TEXT PRIMARY KEY,
  title       TEXT NOT NULL,
  subtitle    TEXT,
  image_url   TEXT,
  cta_label   TEXT,
  cta_href    TEXT,
  badge       TEXT,
  active      INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  sort_order  INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS youtube_videos (
  id         TEXT PRIMARY KEY,
  title      TEXT NOT NULL,
  youtube_id TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  active     INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sponsors (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  logo_url    TEXT,
  website_url TEXT,
  tier        TEXT NOT NULL DEFAULT 'partner',
  active      INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  sort_order  INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS contact_messages (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  email      TEXT NOT NULL,
  subject    TEXT NOT NULL,
  message    TEXT NOT NULL,
  handled     INTEGER NOT NULL DEFAULT 0 CHECK (handled IN (0,1)),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id          TEXT PRIMARY KEY,
  actor_id    TEXT REFERENCES users(id) ON DELETE SET NULL,
  actor_email TEXT,
  action      TEXT NOT NULL,
  entity_type TEXT,
  entity_id   TEXT,
  meta        TEXT,
  ip          TEXT,
  created_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_actor ON audit_logs(actor_id);

CREATE TABLE IF NOT EXISTS rate_limits (
  key          TEXT PRIMARY KEY,
  attempts     INTEGER NOT NULL DEFAULT 0,
  window_start INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS app_settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
