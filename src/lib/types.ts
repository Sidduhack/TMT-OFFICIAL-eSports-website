export type Role = "player" | "tournament_manager" | "payment_manager" | "admin" | "super_admin";

export type UserStatus = "active" | "suspended";

export interface AppEnv {
  DB: D1Database;
  FILES?: R2Bucket;
  SETUP_TOKEN?: string;
  APP_URL?: string;
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
}

export interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  full_name: string;
  phone: string | null;
  role: Role;
  status: UserStatus;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProfileRow {
  user_id: string;
  free_fire_name: string | null;
  free_fire_uid: string | null;
  discord_tag: string | null;
  state: string | null;
  bio: string | null;
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
}

export type SessionUser = {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  status: UserStatus;
  phone: string | null;
  avatarUrl: string | null;
  freeFireName: string | null;
  freeFireUid: string | null;
};

export type GameMode = "solo" | "duo" | "squad";

export type TournamentStatus =
  | "draft"
  | "upcoming"
  | "registration_open"
  | "full"
  | "live"
  | "completed"
  | "cancelled";

export interface TournamentRow {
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
  is_featured: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
  // joined aggregates
  confirmed_count?: number;
  pending_count?: number;
}

export type RegistrationStatus =
  | "pending_payment"
  | "under_review"
  | "confirmed"
  | "rejected"
  | "cancelled";

export interface RegistrationRow {
  id: string;
  tournament_id: string;
  user_id: string;
  team_id: string | null;
  status: RegistrationStatus;
  slot_no: number | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export type PaymentStatus = "pending" | "under_review" | "approved" | "rejected" | "refunded";

export interface PaymentRow {
  id: string;
  registration_id: string;
  user_id: string;
  amount: number;
  method: string;
  reference: string;
  screenshot_url: string | null;
  status: PaymentStatus;
  admin_note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface RoomRow {
  id: string;
  tournament_id: string;
  room_code: string | null;
  room_password: string | null;
  instructions: string | null;
  published: number;
  published_at: string | null;
  updated_by: string | null;
  updated_at: string;
}

export interface ResultRow {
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
  published: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}
