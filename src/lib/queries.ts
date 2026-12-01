import { all, one } from "./db";
import type {
  GameMode,
  PaymentRow,
  ProfileRow,
  RegistrationRow,
  ResultRow,
  RoomRow,
  TournamentRow,
  TournamentStatus,
} from "./types";

export type TournamentWithCounts = TournamentRow & {
  confirmed_count: number;
  pending_count: number;
};

const TOURNAMENT_BASE = `
  SELECT t.*,
    (SELECT COUNT(*) FROM tournament_registrations r
      WHERE r.tournament_id = t.id AND r.status = 'confirmed') AS confirmed_count,
    (SELECT COUNT(*) FROM tournament_registrations r
      WHERE r.tournament_id = t.id AND r.status IN ('pending_payment','under_review')) AS pending_count
  FROM tournaments t`;

export type TournamentOrder = "default" | "date" | "prize" | "newest";

export type TournamentQuery = {
  statuses?: TournamentStatus[];
  mode?: GameMode;
  featuredOnly?: boolean;
  includeArchived?: boolean;
  search?: string;
  order?: TournamentOrder;
  limit?: number;
};

export async function listTournaments(query: TournamentQuery = {}): Promise<TournamentWithCounts[]> {
  const where: string[] = [];
  const params: unknown[] = [];

  if (!query.includeArchived) where.push("t.archived_at IS NULL");
  if (query.statuses?.length) {
    where.push(`t.status IN (${query.statuses.map(() => "?").join(",")})`);
    params.push(...query.statuses);
  }
  if (query.mode) {
    where.push("t.game_mode = ?");
    params.push(query.mode);
  }
  if (query.featuredOnly) where.push("t.is_featured = 1");
  if (query.search) {
    where.push("(t.title LIKE ? OR t.description LIKE ? OR t.map_selection LIKE ?)");
    const like = `%${query.search}%`;
    params.push(like, like, like);
  }

  let orderBy = "t.match_date ASC, t.match_time ASC";
  if (query.order === "prize") orderBy = "t.prize_pool DESC, t.match_date ASC";
  if (query.order === "newest") orderBy = "t.created_at DESC";
  if (query.order === "default" || !query.order) {
    orderBy = `CASE t.status
        WHEN 'live' THEN 0 WHEN 'registration_open' THEN 1 WHEN 'upcoming' THEN 2
        WHEN 'full' THEN 3 WHEN 'completed' THEN 4 ELSE 5 END,
      t.match_date ASC, t.match_time ASC`;
  }

  const sql = `${TOURNAMENT_BASE}
    ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
    ORDER BY ${orderBy}
    LIMIT ?`;
  params.push(query.limit ?? 60);

  return all<TournamentWithCounts>(sql, ...params);
}

export async function getTournament(idOrSlug: string): Promise<TournamentWithCounts | null> {
  return one<TournamentWithCounts>(
    `${TOURNAMENT_BASE} WHERE t.id = ? OR t.slug = ? LIMIT 1`,
    idOrSlug,
    idOrSlug
  );
}

export async function getTournamentById(id: string): Promise<TournamentWithCounts | null> {
  return one<TournamentWithCounts>(`${TOURNAMENT_BASE} WHERE t.id = ? LIMIT 1`, id);
}

export type ParticipantInfo = {
  registration_id: string;
  status: RegistrationRow["status"];
  slot_no: number | null;
  created_at: string;
  team_id: string | null;
  team_name: string | null;
  team_tag: string | null;
  member_count: number;
  user_id: string;
  full_name: string;
  email: string;
  phone: string | null;
  free_fire_name: string | null;
  free_fire_uid: string | null;
  avatar_url: string | null;
};

export async function getTournamentParticipants(tournamentId: string): Promise<ParticipantInfo[]> {
  return all<ParticipantInfo>(
    `SELECT r.id AS registration_id, r.status, r.slot_no, r.created_at, r.team_id,
            tm.name AS team_name, tm.tag AS team_tag,
            (SELECT COUNT(*) FROM team_members m WHERE m.team_id = r.team_id) AS member_count,
            u.id AS user_id, u.full_name, u.email, u.phone,
            p.free_fire_name, p.free_fire_uid, p.avatar_url
       FROM tournament_registrations r
       JOIN users u ON u.id = r.user_id
       LEFT JOIN player_profiles p ON p.user_id = u.id
       LEFT JOIN teams tm ON tm.id = r.team_id
      WHERE r.tournament_id = ?
      ORDER BY CASE r.status WHEN 'confirmed' THEN 0 WHEN 'under_review' THEN 1
                             WHEN 'pending_payment' THEN 2 ELSE 3 END,
               r.slot_no IS NULL, r.slot_no ASC, r.created_at ASC`,
    tournamentId
  );
}

export async function getMyRegistration(
  tournamentId: string,
  userId: string
): Promise<RegistrationRow | null> {
  return one<RegistrationRow>(
    `SELECT * FROM tournament_registrations
      WHERE tournament_id = ? AND (user_id = ?
        OR team_id IN (SELECT team_id FROM team_members WHERE user_id = ?))
      ORDER BY CASE status WHEN 'confirmed' THEN 0 WHEN 'under_review' THEN 1
                           WHEN 'pending_payment' THEN 2 ELSE 3 END
      LIMIT 1`,
    tournamentId,
    userId,
    userId
  );
}

export async function getLatestPayment(registrationId: string): Promise<PaymentRow | null> {
  return one<PaymentRow>(
    "SELECT * FROM payments WHERE registration_id = ? ORDER BY created_at DESC LIMIT 1",
    registrationId
  );
}

export type MyRegistration = RegistrationRow & {
  title: string;
  slug: string;
  match_date: string;
  match_time: string;
  game_mode: GameMode;
  entry_fee: number;
  tournament_status: TournamentStatus;
  confirmed_count: number;
  max_slots: number;
  team_name: string | null;
  payment_status: PaymentRow["status"] | null;
  room_ready: number;
};

export async function getMyRegistrations(userId: string): Promise<MyRegistration[]> {
  return all<MyRegistration>(
    `SELECT r.*, t.title, t.slug, t.match_date, t.match_time, t.game_mode, t.entry_fee,
            t.status AS tournament_status, t.max_slots,
            (SELECT COUNT(*) FROM tournament_registrations c
              WHERE c.tournament_id = t.id AND c.status = 'confirmed') AS confirmed_count,
            tm.name AS team_name,
            (SELECT p.status FROM payments p WHERE p.registration_id = r.id
              ORDER BY p.created_at DESC LIMIT 1) AS payment_status,
            (SELECT COUNT(*) FROM match_rooms mr
              WHERE mr.tournament_id = t.id AND mr.published = 1) AS room_ready
       FROM tournament_registrations r
       JOIN tournaments t ON t.id = r.tournament_id
       LEFT JOIN teams tm ON tm.id = r.team_id
      WHERE r.user_id = ?
         OR EXISTS (SELECT 1 FROM team_members m WHERE m.team_id = r.team_id AND m.user_id = ?)
      ORDER BY t.match_date DESC, t.match_time DESC`,
    userId,
    userId
  );
}

export async function getRoom(tournamentId: string): Promise<RoomRow | null> {
  return one<RoomRow>("SELECT * FROM match_rooms WHERE tournament_id = ?", tournamentId);
}

export type RoomPreview = Pick<RoomRow, "instructions" | "published">;

/** Safe room-page projection: never loads room_code or room_password. */
export async function getRoomPreview(tournamentId: string): Promise<RoomPreview | null> {
  return one<RoomPreview>(
    "SELECT instructions, published FROM match_rooms WHERE tournament_id = ?",
    tournamentId
  );
}

export type RoomAccess = {
  authorized: boolean;
  registration: RegistrationRow | null;
  viaTeam: boolean;
};

/**
 * Room credentials are only ever resolved server-side after confirming that the
 * viewer holds a *confirmed* registration (directly or through their team).
 */
export async function getRoomAccess(tournamentId: string, userId: string): Promise<RoomAccess> {
  const direct = await one<RegistrationRow>(
    `SELECT * FROM tournament_registrations
      WHERE tournament_id = ? AND user_id = ? AND status = 'confirmed' LIMIT 1`,
    tournamentId,
    userId
  );
  if (direct) return { authorized: true, registration: direct, viaTeam: false };

  const viaTeam = await one<RegistrationRow>(
    `SELECT r.* FROM tournament_registrations r
       JOIN team_members m ON m.team_id = r.team_id
      WHERE r.tournament_id = ? AND m.user_id = ? AND r.status = 'confirmed' LIMIT 1`,
    tournamentId,
    userId
  );
  if (viaTeam) return { authorized: true, registration: viaTeam, viaTeam: true };

  const pending = await getMyRegistration(tournamentId, userId);
  return { authorized: false, registration: pending, viaTeam: false };
}

export type TeamRow = {
  id: string;
  tournament_id: string;
  name: string;
  tag: string | null;
  leader_id: string;
  created_at: string;
  updated_at: string;
};

export type TeamMemberInfo = {
  id: string;
  user_id: string;
  member_role: "leader" | "member";
  joined_at: string;
  full_name: string;
  email: string;
  free_fire_name: string | null;
  free_fire_uid: string | null;
  avatar_url: string | null;
};

export type TeamContext = {
  team: TeamRow;
  tournament: TournamentWithCounts;
  members: TeamMemberInfo[];
  registration: RegistrationRow | null;
  isLeader: boolean;
};

export async function getTeamContext(
  tournamentId: string,
  userId: string
): Promise<TeamContext | null> {
  const team = await one<TeamRow>(
    `SELECT DISTINCT tm.* FROM teams tm
       LEFT JOIN team_members m ON m.team_id = tm.id
      WHERE tm.tournament_id = ? AND (tm.leader_id = ? OR m.user_id = ?)
      LIMIT 1`,
    tournamentId,
    userId,
    userId
  );
  if (!team) return null;

  const [tournament, members, registration] = await Promise.all([
    getTournamentById(team.tournament_id),
    all<TeamMemberInfo>(
      `SELECT m.id, m.user_id, m.member_role, m.joined_at,
              u.full_name, u.email, p.free_fire_name, p.free_fire_uid, p.avatar_url
         FROM team_members m
         JOIN users u ON u.id = m.user_id
         LEFT JOIN player_profiles p ON p.user_id = u.id
        WHERE m.team_id = ?
        ORDER BY m.member_role = 'leader' DESC, m.joined_at ASC`,
      team.id
    ),
    one<RegistrationRow>("SELECT * FROM tournament_registrations WHERE team_id = ?", team.id),
  ]);

  if (!tournament) return null;
  return {
    team,
    tournament,
    members,
    registration,
    isLeader: team.leader_id === userId,
  };
}

export type MyTeamSummary = {
  team: TeamRow;
  tournament_title: string;
  tournament_slug: string;
  tournament_id: string;
  match_date: string;
  game_mode: GameMode;
  tournament_status: TournamentStatus;
  member_count: number;
  registration_status: RegistrationRow["status"] | null;
  is_leader: number;
};

type MyTeamRow = TeamRow & Omit<MyTeamSummary, "team">;

export async function getMyTeams(userId: string): Promise<MyTeamSummary[]> {
  const rows = await all<MyTeamRow>(
    `SELECT tm.*, t.title AS tournament_title, t.slug AS tournament_slug,
            t.id AS tournament_id, t.match_date, t.game_mode,
            t.status AS tournament_status,
            (SELECT COUNT(*) FROM team_members m2 WHERE m2.team_id = tm.id) AS member_count,
            r.status AS registration_status,
            (tm.leader_id = ?) AS is_leader
       FROM teams tm
       JOIN tournaments t ON t.id = tm.tournament_id
       LEFT JOIN team_members m ON m.team_id = tm.id
       LEFT JOIN tournament_registrations r ON r.team_id = tm.id
      WHERE tm.leader_id = ? OR m.user_id = ?
      GROUP BY tm.id
      ORDER BY t.match_date DESC
      LIMIT 30`,
    userId,
    userId,
    userId
  );

  // D1 returns flat rows; the rest of the app expects the team nested.
  return rows.map((row) => {
    const {
      tournament_title,
      tournament_slug,
      tournament_id,
      match_date,
      game_mode,
      tournament_status,
      member_count,
      registration_status,
      is_leader,
      ...team
    } = row;
    return {
      team: { ...team, tournament_id },
      tournament_title,
      tournament_slug,
      tournament_id,
      match_date,
      game_mode,
      tournament_status,
      member_count,
      registration_status,
      is_leader,
    } satisfies MyTeamSummary;
  });
}

export type InvitationInfo = {
  id: string;
  team_id: string;
  status: "pending" | "accepted" | "rejected" | "cancelled";
  created_at: string;
  responded_at: string | null;
  team_name: string;
  tournament_id: string;
  tournament_title: string;
  tournament_slug: string;
  game_mode: GameMode;
  invited_user_id: string;
  invited_user_name: string;
  invited_user_ff: string | null;
  direction: "incoming" | "outgoing";
};

export async function getInvitations(userId: string): Promise<InvitationInfo[]> {
  return all<InvitationInfo>(
    `SELECT i.id, i.team_id, i.status, i.created_at, i.responded_at,
            tm.name AS team_name, t.id AS tournament_id, t.title AS tournament_title,
            t.slug AS tournament_slug, t.game_mode, i.invited_user_id,
            u.full_name AS invited_user_name, p.free_fire_name AS invited_user_ff,
            CASE WHEN i.invited_user_id = ? THEN 'incoming' ELSE 'outgoing' END AS direction
       FROM team_invitations i
       JOIN teams tm ON tm.id = i.team_id
       JOIN tournaments t ON t.id = tm.tournament_id
       JOIN users u ON u.id = i.invited_user_id
       LEFT JOIN player_profiles p ON p.user_id = u.id
      WHERE i.invited_user_id = ?
         OR EXISTS (SELECT 1 FROM teams own WHERE own.id = i.team_id AND own.leader_id = ?)
      ORDER BY CASE i.status WHEN 'pending' THEN 0 ELSE 1 END, i.created_at DESC
      LIMIT 40`,
    userId,
    userId,
    userId
  );
}

export async function getPlayerProfile(userId: string): Promise<ProfileRow | null> {
  return one<ProfileRow>("SELECT * FROM player_profiles WHERE user_id = ?", userId);
}

export async function getTeamMembers(teamId: string): Promise<TeamMemberInfo[]> {
  return all<TeamMemberInfo>(
    `SELECT m.id, m.user_id, m.member_role, m.joined_at,
            u.full_name, u.email, p.free_fire_name, p.free_fire_uid, p.avatar_url
       FROM team_members m
       JOIN users u ON u.id = m.user_id
       LEFT JOIN player_profiles p ON p.user_id = u.id
      WHERE m.team_id = ?
      ORDER BY m.member_role = 'leader' DESC, m.joined_at ASC`,
    teamId
  );
}

export type TeamPendingInvite = {
  id: string;
  invited_user_id: string;
  created_at: string;
  full_name: string;
  free_fire_name: string | null;
};

export async function getTeamPendingInvitations(teamId: string): Promise<TeamPendingInvite[]> {
  return all<TeamPendingInvite>(
    `SELECT i.id, i.invited_user_id, i.created_at, u.full_name, p.free_fire_name
       FROM team_invitations i
       JOIN users u ON u.id = i.invited_user_id
       LEFT JOIN player_profiles p ON p.user_id = u.id
      WHERE i.team_id = ? AND i.status = 'pending'
      ORDER BY i.created_at DESC`,
    teamId
  );
}

export type LeaderboardPeriod = "daily" | "weekly" | "monthly" | "all";

export type LeaderboardEntry = {
  user_id: string;
  name: string;
  free_fire_name: string | null;
  avatar_url: string | null;
  state: string | null;
  points: number;
  kills: number;
  events: number;
  best_placement: number;
};

function todayIST(): string {
  return new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function periodStart(period: LeaderboardPeriod): string | null {
  if (period === "all") return null;
  const days = period === "daily" ? 0 : period === "weekly" ? 6 : 29;
  return new Date(Date.now() + 5.5 * 60 * 60 * 1000 - days * 86_400_000).toISOString().slice(0, 10);
}

export async function getLeaderboard(
  period: LeaderboardPeriod = "all",
  limit = 25
): Promise<LeaderboardEntry[]> {
  const start = periodStart(period);
  const today = todayIST();
  const params: unknown[] = [];
  let where = "";
  if (start) {
    where = "WHERE le.period_day >= ? AND le.period_day <= ?";
    params.push(start, today);
  }
  params.push(limit);

  return all<LeaderboardEntry>(
    `SELECT u.id AS user_id,
            u.full_name AS name,
            p.free_fire_name, p.avatar_url, p.state,
            SUM(le.total_points) AS points,
            SUM(le.kills) AS kills,
            COUNT(DISTINCT le.tournament_id) AS events,
            MIN(CASE WHEN mr.placement > 0 THEN mr.placement END) AS best_placement
       FROM leaderboard_entries le
       JOIN users u ON u.id = le.user_id
       LEFT JOIN player_profiles p ON p.user_id = u.id
       LEFT JOIN match_results mr ON mr.id = le.result_id
       ${where}
      GROUP BY u.id
      ORDER BY points DESC, kills DESC, events DESC
      LIMIT ?`,
    ...params
  );
}

export type RecentResult = ResultRow & {
  tournament_title: string;
  tournament_slug: string;
  match_date: string;
  game_mode: GameMode;
};

export async function getRecentResults(limit = 8): Promise<RecentResult[]> {
  return all<RecentResult>(
    `SELECT mr.*, t.title AS tournament_title, t.slug AS tournament_slug,
            t.match_date, t.game_mode
       FROM match_results mr
       JOIN tournaments t ON t.id = mr.tournament_id
      WHERE mr.published = 1
      ORDER BY t.match_date DESC, mr.total_points DESC
      LIMIT ?`,
    limit
  );
}

export async function getPublishedResults(tournamentId: string): Promise<ResultRow[]> {
  return all<ResultRow>(
    `SELECT * FROM match_results WHERE tournament_id = ? AND published = 1
      ORDER BY total_points DESC, kills DESC`,
    tournamentId
  );
}

export async function getAllResultsForTournament(tournamentId: string): Promise<ResultRow[]> {
  return all<ResultRow>(
    `SELECT * FROM match_results WHERE tournament_id = ?
      ORDER BY total_points DESC, kills DESC`,
    tournamentId
  );
}

export type PlayerPerformance = {
  results: Array<ResultRow & { tournament_title: string; match_date: string; game_mode: GameMode }>;
  totals: { matches: number; kills: number; points: number; best: number | null };
};

export async function getPlayerPerformance(userId: string): Promise<PlayerPerformance> {
  const results = await all<
    ResultRow & { tournament_title: string; match_date: string; game_mode: GameMode }
  >(
    `SELECT mr.*, t.title AS tournament_title, t.match_date, t.game_mode
       FROM match_results mr
       JOIN tournaments t ON t.id = mr.tournament_id
       LEFT JOIN team_members m ON m.team_id = mr.team_id AND m.user_id = ?
      WHERE mr.published = 1 AND (mr.user_id = ? OR m.user_id IS NOT NULL)
      ORDER BY t.match_date DESC`,
    userId,
    userId
  );

  const totals = results.reduce(
    (acc, row) => {
      acc.kills += row.kills;
      acc.points += row.total_points;
      if (row.placement > 0) acc.best = acc.best === null ? row.placement : Math.min(acc.best, row.placement);
      return acc;
    },
    { matches: results.length, kills: 0, points: 0, best: null as number | null }
  );

  return { results, totals };
}

export type PlatformStats = {
  players: number;
  teams: number;
  tournaments: number;
  active_tournaments: number;
  completed_matches: number;
  prize_pool: number;
};

export async function getPlatformStats(): Promise<PlatformStats> {
  const row = await one<PlatformStats>(
    `SELECT
       (SELECT COUNT(*) FROM users WHERE role = 'player' AND status = 'active') AS players,
       (SELECT COUNT(*) FROM teams) AS teams,
       (SELECT COUNT(*) FROM tournaments WHERE archived_at IS NULL) AS tournaments,
       (SELECT COUNT(*) FROM tournaments WHERE status IN ('live','registration_open','upcoming','full')
          AND archived_at IS NULL) AS active_tournaments,
       (SELECT COUNT(*) FROM tournaments WHERE status = 'completed') AS completed_matches,
       (SELECT COALESCE(SUM(prize_pool), 0) FROM tournaments WHERE status <> 'cancelled') AS prize_pool`
  );
  return row ?? { players: 0, teams: 0, tournaments: 0, active_tournaments: 0, completed_matches: 0, prize_pool: 0 };
}

export type BannerRow = {
  id: string;
  title: string;
  subtitle: string | null;
  image_url: string | null;
  cta_label: string | null;
  cta_href: string | null;
  badge: string | null;
  active: number;
  sort_order: number;
};

export type VideoRow = {
  id: string;
  title: string;
  youtube_id: string;
  sort_order: number;
  active: number;
};

export type SponsorRow = {
  id: string;
  name: string;
  logo_url: string | null;
  website_url: string | null;
  tier: string;
  active: number;
  sort_order: number;
};

export async function getActiveBanners(): Promise<BannerRow[]> {
  return all<BannerRow>(
    "SELECT * FROM homepage_banners WHERE active = 1 ORDER BY sort_order ASC, created_at DESC LIMIT 8"
  );
}

export async function getActiveVideos(): Promise<VideoRow[]> {
  return all<VideoRow>(
    "SELECT * FROM youtube_videos WHERE active = 1 ORDER BY sort_order ASC, created_at DESC LIMIT 6"
  );
}

export async function getActiveSponsors(): Promise<SponsorRow[]> {
  return all<SponsorRow>(
    "SELECT * FROM sponsors WHERE active = 1 ORDER BY sort_order ASC, created_at ASC"
  );
}

export type NotificationRow = {
  id: string;
  title: string;
  body: string;
  type: "info" | "success" | "warning" | "error";
  link: string | null;
  read_at: string | null;
  created_at: string;
};

export async function getNotifications(userId: string, limit = 40): Promise<NotificationRow[]> {
  return all<NotificationRow>(
    "SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT ?",
    userId,
    limit
  );
}

export async function getUnreadNotificationCount(userId: string): Promise<number> {
  const row = await one<{ count: number }>(
    "SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND read_at IS NULL",
    userId
  );
  return row?.count ?? 0;
}

export async function getPaymentForRegistration(registrationId: string) {
  return one<PaymentRow & { tournament_title: string }>(
    `SELECT p.*, t.title AS tournament_title
       FROM payments p
       JOIN tournament_registrations r ON r.id = p.registration_id
       JOIN tournaments t ON t.id = r.tournament_id
      WHERE p.registration_id = ?
      ORDER BY p.created_at DESC LIMIT 1`,
    registrationId
  );
}
