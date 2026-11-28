import { all, one } from "./db";
import type { PaymentRow, Role, TournamentStatus, UserStatus } from "./types";

export type AdminStats = {
  players: number;
  teams: number;
  tournaments: number;
  active_tournaments: number;
  pending_registrations: number;
  pending_payments: number;
  completed_matches: number;
  revenue_verified: number;
};

export async function getAdminStats(): Promise<AdminStats> {
  const row = await one<AdminStats>(
    `SELECT
      (SELECT COUNT(*) FROM users WHERE role = 'player') AS players,
      (SELECT COUNT(*) FROM teams) AS teams,
      (SELECT COUNT(*) FROM tournaments WHERE archived_at IS NULL) AS tournaments,
      (SELECT COUNT(*) FROM tournaments WHERE status IN ('live','registration_open','upcoming','full') AND archived_at IS NULL) AS active_tournaments,
      (SELECT COUNT(*) FROM tournament_registrations WHERE status IN ('pending_payment','under_review')) AS pending_registrations,
      (SELECT COUNT(*) FROM payments WHERE status IN ('pending','under_review')) AS pending_payments,
      (SELECT COUNT(*) FROM tournaments WHERE status = 'completed') AS completed_matches,
      (SELECT COALESCE(SUM(amount), 0) FROM payments WHERE status = 'approved') AS revenue_verified`
  );
  return (
    row ?? {
      players: 0,
      teams: 0,
      tournaments: 0,
      active_tournaments: 0,
      pending_registrations: 0,
      pending_payments: 0,
      completed_matches: 0,
      revenue_verified: 0,
    }
  );
}

export type AdminPlayerRow = {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  role: Role;
  status: UserStatus;
  created_at: string;
  last_login_at: string | null;
  free_fire_name: string | null;
  free_fire_uid: string | null;
  avatar_url: string | null;
  registrations: number;
  teams: number;
};

export async function listPlayers(options: {
  search?: string;
  status?: string;
  role?: string;
  limit?: number;
}): Promise<AdminPlayerRow[]> {
  const where: string[] = [];
  const params: unknown[] = [];
  if (options.search) {
    where.push("(u.full_name LIKE ? OR u.email LIKE ? OR p.free_fire_uid LIKE ? OR p.free_fire_name LIKE ?)");
    const like = `%${options.search}%`;
    params.push(like, like, like, like);
  }
  if (options.status && options.status !== "all") {
    where.push("u.status = ?");
    params.push(options.status);
  }
  if (options.role && options.role !== "all") {
    where.push("u.role = ?");
    params.push(options.role);
  }
  params.push(options.limit ?? 100);

  return all<AdminPlayerRow>(
    `SELECT u.id, u.full_name, u.email, u.phone, u.role, u.status, u.created_at, u.last_login_at,
            p.free_fire_name, p.free_fire_uid, p.avatar_url,
            (SELECT COUNT(*) FROM tournament_registrations r WHERE r.user_id = u.id) AS registrations,
            (SELECT COUNT(DISTINCT tm.id) FROM teams tm
               LEFT JOIN team_members m ON m.team_id = tm.id
              WHERE tm.leader_id = u.id OR m.user_id = u.id) AS teams
       FROM users u
       LEFT JOIN player_profiles p ON p.user_id = u.id
       ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
       ORDER BY u.created_at DESC
       LIMIT ?`,
    ...params
  );
}

export type AdminTeamRow = {
  id: string;
  name: string;
  tag: string | null;
  tournament_id: string;
  tournament_title: string;
  tournament_slug: string;
  leader_name: string;
  leader_email: string;
  member_count: number;
  registration_status: string | null;
  created_at: string;
};

export async function listAllTeams(search?: string): Promise<AdminTeamRow[]> {
  const params: unknown[] = [];
  let where = "";
  if (search) {
    where = "WHERE tm.name LIKE ? OR t.title LIKE ? OR u.full_name LIKE ?";
    const like = `%${search}%`;
    params.push(like, like, like);
  }
  return all<AdminTeamRow>(
    `SELECT tm.id, tm.name, tm.tag, tm.tournament_id, t.title AS tournament_title, t.slug AS tournament_slug,
            u.full_name AS leader_name, u.email AS leader_email,
            (SELECT COUNT(*) FROM team_members m WHERE m.team_id = tm.id) AS member_count,
            r.status AS registration_status, tm.created_at
       FROM teams tm
       JOIN tournaments t ON t.id = tm.tournament_id
       JOIN users u ON u.id = tm.leader_id
       LEFT JOIN tournament_registrations r ON r.team_id = tm.id
       ${where}
       ORDER BY tm.created_at DESC
       LIMIT 100`,
    ...params
  );
}

export type AdminPaymentRow = PaymentRow & {
  player_name: string;
  player_email: string;
  tournament_title: string;
  tournament_slug: string;
  registration_status: string;
  reviewer_name: string | null;
};

export async function listPayments(status?: string, limit = 100): Promise<AdminPaymentRow[]> {
  const params: unknown[] = [];
  let where = "";
  if (status && status !== "all") {
    where = "WHERE p.status = ?";
    params.push(status);
  }
  params.push(limit);
  return all<AdminPaymentRow>(
    `SELECT p.*, u.full_name AS player_name, u.email AS player_email,
            t.title AS tournament_title, t.slug AS tournament_slug,
            r.status AS registration_status,
            rv.full_name AS reviewer_name
       FROM payments p
       JOIN users u ON u.id = p.user_id
       JOIN tournament_registrations r ON r.id = p.registration_id
       JOIN tournaments t ON t.id = r.tournament_id
       LEFT JOIN users rv ON rv.id = p.reviewed_by
       ${where}
       ORDER BY CASE p.status WHEN 'under_review' THEN 0 WHEN 'pending' THEN 1 ELSE 2 END,
                p.created_at DESC
       LIMIT ?`,
    ...params
  );
}

export type AdminTournamentRow = {
  id: string;
  title: string;
  slug: string;
  game_mode: string;
  match_date: string;
  match_time: string;
  status: TournamentStatus;
  entry_fee: number;
  prize_pool: number;
  max_slots: number;
  confirmed_count: number;
  pending_count: number;
  archived_at: string | null;
  is_featured: number;
};

export async function listAdminTournaments(): Promise<AdminTournamentRow[]> {
  return all<AdminTournamentRow>(
    `SELECT t.id, t.title, t.slug, t.game_mode, t.match_date, t.match_time, t.status,
            t.entry_fee, t.prize_pool, t.max_slots, t.archived_at, t.is_featured,
            (SELECT COUNT(*) FROM tournament_registrations r WHERE r.tournament_id = t.id AND r.status = 'confirmed') AS confirmed_count,
            (SELECT COUNT(*) FROM tournament_registrations r WHERE r.tournament_id = t.id AND r.status IN ('pending_payment','under_review')) AS pending_count
       FROM tournaments t
      ORDER BY t.match_date DESC, t.created_at DESC
      LIMIT 200`
  );
}

export type AuditRow = {
  id: string;
  actor_email: string | null;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  meta: string | null;
  ip: string | null;
  created_at: string;
};

export async function listAuditLogs(search?: string, limit = 200): Promise<AuditRow[]> {
  const params: unknown[] = [];
  let where = "";
  if (search) {
    where = "WHERE action LIKE ? OR actor_email LIKE ? OR entity_type LIKE ?";
    const like = `%${search}%`;
    params.push(like, like, like);
  }
  params.push(limit);
  return all<AuditRow>(
    `SELECT id, actor_email, action, entity_type, entity_id, meta, ip, created_at
       FROM audit_logs ${where} ORDER BY created_at DESC LIMIT ?`,
    ...params
  );
}

export type ContactRow = {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  handled: number;
  created_at: string;
};

export async function listContactMessages(): Promise<ContactRow[]> {
  return all<ContactRow>(
    "SELECT * FROM contact_messages ORDER BY handled ASC, created_at DESC LIMIT 60"
  );
}

export async function getPendingPaymentCount(): Promise<number> {
  const row = await one<{ count: number }>(
    "SELECT COUNT(*) AS count FROM payments WHERE status IN ('pending','under_review')"
  );
  return row?.count ?? 0;
}

export async function getPendingRegistrationCount(): Promise<number> {
  const row = await one<{ count: number }>(
    "SELECT COUNT(*) AS count FROM tournament_registrations WHERE status IN ('pending_payment','under_review')"
  );
  return row?.count ?? 0;
}

export async function listAllRegistrationsForAdmin(limit = 100) {
  return all<{
    id: string;
    status: string;
    created_at: string;
    player_name: string;
    player_email: string;
    tournament_title: string;
    tournament_slug: string;
    team_name: string | null;
    game_mode: string;
  }>(
    `SELECT r.id, r.status, r.created_at, u.full_name AS player_name, u.email AS player_email,
            t.title AS tournament_title, t.slug AS tournament_slug, tm.name AS team_name, t.game_mode
       FROM tournament_registrations r
       JOIN users u ON u.id = r.user_id
       JOIN tournaments t ON t.id = r.tournament_id
       LEFT JOIN teams tm ON tm.id = r.team_id
      ORDER BY r.created_at DESC LIMIT ?`,
    limit
  );
}
