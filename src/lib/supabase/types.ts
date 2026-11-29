/**
 * Row shapes for the five Supabase projects.
 *
 * Hand-written on purpose: `supabase gen types` needs a live project per
 * database, and these five schemas change alongside the SQL in
 * supabase/migrations. Keep them in sync with those files.
 *
 * Timestamps are ISO strings over the wire (Postgres timestamptz), which is
 * what the existing D1 code already passes around, so mapping stays trivial.
 */

export type UserRole =
  | "player"
  | "tournament_manager"
  | "payment_manager"
  | "admin"
  | "super_admin";

export type GameMode = "solo" | "duo" | "squad";

export type TournamentStatus =
  | "draft"
  | "upcoming"
  | "registration_open"
  | "full"
  | "live"
  | "completed"
  | "cancelled";

export type RegistrationStatus =
  | "pending_payment"
  | "under_review"
  | "confirmed"
  | "rejected"
  | "cancelled";

export type PaymentStatus = "pending" | "under_review" | "approved" | "rejected" | "refunded";

/* ------------------------------------------------------------------ identity */
export type UserRow = {
  id: string;
  email: string;
  password_hash: string;
  full_name: string;
  phone: string | null;
  role: UserRole;
  status: "active" | "suspended";
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
};

export type PlayerProfileRow = {
  user_id: string;
  free_fire_name: string | null;
  free_fire_uid: string | null;
  discord_tag: string | null;
  state: string | null;
  bio: string | null;
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
};

export type SessionRow = {
  token_hash: string;
  user_id: string;
  created_at: string;
  expires_at: string;
  ip: string | null;
  user_agent: string | null;
  revoked_at: string | null;
};

/* --------------------------------------------------------------- tournaments */
export type TournamentRow = {
  id: string;
  slug: string;
  title: string;
  description: string;
  banner_url: string | null;
  game_mode: GameMode;
  map_selection: string | null;
  match_date: string;
  match_time: string;
  registration_deadline: string;
  entry_fee: number;
  prize_pool: number;
  max_slots: number;
  status: TournamentStatus;
  rules: string;
  is_featured: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
};

export type TeamRow = {
  id: string;
  tournament_id: string;
  name: string;
  tag: string | null;
  leader_id: string;
  leader_name: string | null;
  created_at: string;
  updated_at: string;
};

export type RegistrationRow = {
  id: string;
  tournament_id: string;
  user_id: string;
  team_id: string | null;
  player_name: string;
  player_email: string;
  status: RegistrationStatus;
  slot_no: number | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export type MatchRoomRow = {
  id: string;
  tournament_id: string;
  room_code: string | null;
  room_password: string | null;
  instructions: string | null;
  published: boolean;
  published_at: string | null;
  updated_by: string | null;
  updated_at: string;
};

export type MatchResultRow = {
  id: string;
  tournament_id: string;
  registration_id: string;
  team_id: string | null;
  user_id: string | null;
  display_name: string;
  kills: number;
  placement: number;
  placement_points: number;
  total_points: number;
  screenshot_url: string | null;
  published: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type LeaderboardRow = {
  id: string;
  user_id: string;
  tournament_id: string;
  result_id: string;
  display_name: string;
  team_name: string | null;
  kills: number;
  placement_points: number;
  total_points: number;
  period_day: string;
  recorded_at: string;
};

/* ------------------------------------------------------------------ payments */
export type PaymentRow = {
  id: string;
  registration_id: string;
  user_id: string;
  player_email: string;
  tournament_title: string;
  tournament_slug: string | null;
  amount: number;
  method: string;
  reference: string;
  proof_path: string | null;
  screenshot_url: string | null;
  status: PaymentStatus;
  admin_note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
};

/* ------------------------------------------------------------------- content */
export type NotificationRow = {
  id: string;
  user_id: string;
  title: string;
  body: string;
  type: "info" | "success" | "warning" | "error";
  link: string | null;
  read_at: string | null;
  created_at: string;
};

export type AppSettingRow = {
  key: string;
  value: string;
  is_public: boolean;
  updated_at: string;
};

export type BannerRow = {
  id: string;
  title: string;
  subtitle: string | null;
  image_url: string | null;
  cta_label: string | null;
  cta_href: string | null;
  badge: string | null;
  active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

/* --------------------------------------------------------------------- audit */
export type AuditLogRow = {
  id: number;
  actor_id: string | null;
  actor_email: string | null;
  actor_role: string | null;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  meta: Record<string, unknown>;
  ip: string | null;
  user_agent: string | null;
  created_at: string;
};
