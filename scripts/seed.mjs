#!/usr/bin/env node
/**
 * TMT OFFICIAL — local development seed.
 *
 * Creates demo players, tournaments, a completed event with published results,
 * a match room and homepage banners so the UI can be reviewed locally.
 *
 * This script is for LOCAL DEVELOPMENT ONLY. It is never applied to production
 * automatically and contains no administrator account: the first Super Admin is
 * created through the /setup wizard. No default passwords exist in this codebase.
 *
 * Usage:  npm run db:local && npm run db:seed:local
 */
import { execFileSync } from "node:child_process";
import { pbkdf2Sync, randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const ITERATIONS = 150_000;

function hashPassword(password) {
  const salt = randomBytes(16);
  const derived = pbkdf2Sync(password, salt, ITERATIONS, 32, "sha256");
  return `pbkdf2$${ITERATIONS}$${salt.toString("base64")}$${derived.toString("base64")}`;
}

function iso(daysFromNow, hour = 20) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + daysFromNow);
  date.setUTCHours(hour - 5, 30, 0, 0); // 20:00 IST
  return date.toISOString();
}

function dateOnly(daysFromNow) {
  return iso(daysFromNow).slice(0, 10);
}

const password = process.env.SEED_PASSWORD || `${randomBytes(6).toString("base64url")}Aa1`;
const passwordHash = hashPassword(password);
const now = new Date().toISOString();

const players = [
  { id: "seed-player-aarav", name: "Aarav Sharma", email: "aarav@example.com", ign: "TMT•Aarav", uid: "110022001", state: "Maharashtra" },
  { id: "seed-player-ishaan", name: "Ishaan Verma", email: "ishaan@example.com", ign: "TMT•Ishaan", uid: "110022002", state: "Delhi" },
  { id: "seed-player-rohan", name: "Rohan Das", email: "rohan@example.com", ign: "TMT•Rohan", uid: "110022003", state: "West Bengal" },
  { id: "seed-player-kabir", name: "Kabir Nair", email: "kabir@example.com", ign: "TMT•Kabir", uid: "110022004", state: "Kerala" },
];

const tournaments = [
  {
    id: "seed-t-solo-open",
    slug: "tmt-ignition-solo",
    title: "TMT Ignition — Solo Open",
    description:
      "Open solo lobby for rising Free Fire competitors. Bermuda Remastered, three-drop format, points verified and published within 24 hours.",
    banner: "/images/tournament-solo.jpg",
    mode: "solo",
    map: "Bermuda Remastered",
    date: dateOnly(2),
    time: "20:00",
    deadline: iso(1, 18),
    fee: 0,
    prize: 500,
    slots: 48,
    status: "registration_open",
    featured: 1,
    rules: "Only mobile devices are allowed.\nTeaming, hacks or third-party tools lead to a permanent ban.\nJoin the custom room 10 minutes before start.\nScreenshot your final placement.",
  },
  {
    id: "seed-t-duo-paid",
    slug: "tmt-duo-clash",
    title: "TMT Duo Clash — ₹3,000 Prize Pool",
    description:
      "Competitive duo lobby with manual payment verification. Both teammates must be on the roster before registering.",
    banner: "/images/tournament-squad.jpg",
    mode: "duo",
    map: "Purgatory",
    date: dateOnly(4),
    time: "21:00",
    deadline: iso(3, 19),
    fee: 49,
    prize: 3000,
    slots: 32,
    status: "registration_open",
    featured: 0,
    rules: "Entry fee is ₹49 per team.\nPayments are verified manually before slots are confirmed.\nNo emulator players.\nRoom credentials unlock for confirmed teams only.",
  },
  {
    id: "seed-t-squad-open",
    slug: "tmt-squad-showdown",
    title: "TMT Squad Showdown",
    description:
      "Four-player squads, 24 slots, full points system. Free entry for the community season opener.",
    banner: "/images/tournament-squad.jpg",
    mode: "squad",
    map: "Alpine",
    date: dateOnly(6),
    time: "20:30",
    deadline: iso(5, 18),
    fee: 0,
    prize: 8000,
    slots: 24,
    status: "registration_open",
    featured: 1,
    rules: "Squads of four, up to six registered members.\nActive lineup is four players.\nScreenshot the result screen after every match.",
  },
  {
    id: "seed-t-completed",
    slug: "midnight-mayhem-solo",
    title: "Midnight Mayhem — Solo Final",
    description: "Completed solo event used to verify the results and leaderboard pipeline.",
    banner: "/images/tournament-solo.jpg",
    mode: "solo",
    map: "Kalahari",
    date: dateOnly(-4),
    time: "22:00",
    deadline: iso(-5, 18),
    fee: 0,
    prize: 1000,
    slots: 60,
    status: "completed",
    featured: 0,
    rules: "Standard TMT solo rules apply.",
  },
];

const results = [
  { player: 0, kills: 9, placement: 1, points: 12 },
  { player: 1, kills: 6, placement: 2, points: 9 },
  { player: 2, kills: 4, placement: 3, points: 8 },
  { player: 3, kills: 2, placement: 5, points: 5 },
];

const statements = [];

// Clean previous seed rows so the script is re-runnable.
statements.push(`DELETE FROM leaderboard_entries WHERE user_id LIKE 'seed-player-%';`);
statements.push(`DELETE FROM match_results WHERE tournament_id LIKE 'seed-t-%';`);
statements.push(`DELETE FROM match_rooms WHERE tournament_id LIKE 'seed-t-%';`);
statements.push(`DELETE FROM payments WHERE registration_id LIKE 'seed-reg-%';`);
statements.push(`DELETE FROM tournament_registrations WHERE tournament_id LIKE 'seed-t-%';`);
statements.push(`DELETE FROM team_members WHERE team_id LIKE 'seed-team-%';`);
statements.push(`DELETE FROM team_invitations WHERE team_id LIKE 'seed-team-%';`);
statements.push(`DELETE FROM teams WHERE id LIKE 'seed-team-%';`);
statements.push(`DELETE FROM tournaments WHERE id LIKE 'seed-t-%';`);
statements.push(`DELETE FROM homepage_banners WHERE id LIKE 'seed-banner-%';`);
statements.push(`DELETE FROM notifications WHERE user_id LIKE 'seed-player-%';`);
statements.push(`DELETE FROM player_profiles WHERE user_id LIKE 'seed-player-%';`);
statements.push(`DELETE FROM users WHERE id LIKE 'seed-player-%';`);

for (const player of players) {
  statements.push(
    `INSERT INTO users (id, email, password_hash, full_name, phone, role, status, last_login_at, created_at, updated_at)
     VALUES ('${player.id}', '${player.email}', '${passwordHash}', '${player.name}', '+9198765000${player.uid.slice(-2)}', 'player', 'active', NULL, '${now}', '${now}');`
  );
  statements.push(
    `INSERT INTO player_profiles (user_id, free_fire_name, free_fire_uid, discord_tag, state, bio, avatar_url, created_at, updated_at)
     VALUES ('${player.id}', '${player.ign}', '${player.uid}', NULL, '${player.state}', NULL, NULL, '${now}', '${now}');`
  );
}

for (const tournament of tournaments) {
  statements.push(
    `INSERT INTO tournaments (id, slug, title, description, banner_url, game_mode, map_selection, match_date, match_time, registration_deadline, entry_fee, prize_pool, max_slots, status, rules, is_featured, created_by, created_at, updated_at)
     VALUES ('${tournament.id}', '${tournament.slug}', '${tournament.title.replace(/'/g, "''")}', '${tournament.description.replace(/'/g, "''")}', '${tournament.banner}', '${tournament.mode}', '${tournament.map}', '${tournament.date}', '${tournament.time}', '${tournament.deadline}', ${tournament.fee}, ${tournament.prize}, ${tournament.slots}, '${tournament.status}', '${tournament.rules.replace(/'/g, "''")}', ${tournament.featured}, NULL, '${now}', '${now}');`
  );
}

// A demo duo team with a confirmed registration (free event style verification).
statements.push(
  `INSERT INTO teams (id, tournament_id, name, tag, leader_id, created_at, updated_at)
   VALUES ('seed-team-nightowls', 'seed-t-duo-paid', 'Night Owls', 'NOWL', 'seed-player-ishaan', '${now}', '${now}');`
);
statements.push(
  `INSERT INTO team_members (id, team_id, user_id, member_role, joined_at) VALUES
     ('seed-tm-1', 'seed-team-nightowls', 'seed-player-ishaan', 'leader', '${now}'),
     ('seed-tm-2', 'seed-team-nightowls', 'seed-player-rohan', 'member', '${now}');`
);

// Solo open registration
statements.push(
  `INSERT INTO tournament_registrations (id, tournament_id, user_id, team_id, status, slot_no, notes, created_at, updated_at)
   VALUES ('seed-reg-solo-1', 'seed-t-solo-open', 'seed-player-aarav', NULL, 'confirmed', 1, NULL, '${now}', '${now}');`
);

// Duo team registration awaiting payment verification
statements.push(
  `INSERT INTO tournament_registrations (id, tournament_id, user_id, team_id, status, slot_no, notes, created_at, updated_at)
   VALUES ('seed-reg-duo-1', 'seed-t-duo-paid', 'seed-player-ishaan', 'seed-team-nightowls', 'under_review', NULL, NULL, '${now}', '${now}');`
);
statements.push(
  `INSERT INTO payments (id, registration_id, user_id, amount, method, reference, screenshot_url, status, admin_note, reviewed_by, reviewed_at, created_at, updated_at)
   VALUES ('seed-pay-1', 'seed-reg-duo-1', 'seed-player-ishaan', 49, 'upi', 'DEMO-UPI-4471', NULL, 'under_review', NULL, NULL, NULL, '${now}', '${now}');`
);

// Completed tournament: registrations, room, results, leaderboard entries
players.forEach((player, index) => {
  statements.push(
    `INSERT INTO tournament_registrations (id, tournament_id, user_id, team_id, status, slot_no, notes, created_at, updated_at)
     VALUES ('seed-reg-done-${index + 1}', 'seed-t-completed', '${player.id}', NULL, 'confirmed', ${index + 1}, NULL, '${now}', '${now}');`
  );
});
statements.push(
  `INSERT INTO match_rooms (id, tournament_id, room_code, room_password, instructions, published, published_at, updated_by, updated_at)
   VALUES ('seed-room-1', 'seed-t-completed', 'TMT-SEED-4471', '4881', 'Join 10 minutes early. Use only your registered IGN.', 1, '${now}', NULL, '${now}');`
);

results.forEach((result, index) => {
  const player = players[result.player];
  statements.push(
    `INSERT INTO match_results (id, tournament_id, registration_id, team_id, user_id, display_name, kills, placement, placement_points, total_points, screenshot_url, published, created_by, created_at, updated_at)
     VALUES ('seed-result-${index + 1}', 'seed-t-completed', 'seed-reg-done-${result.player + 1}', NULL, '${player.id}', '${player.ign}', ${result.kills}, ${result.placement}, ${result.points - result.kills > 0 ? result.points - result.kills : 0}, ${result.points}, NULL, 1, NULL, '${now}', '${now}');`
  );
  statements.push(
    `INSERT INTO leaderboard_entries (id, user_id, tournament_id, result_id, team_name, kills, placement_points, total_points, period_day, recorded_at)
     VALUES ('seed-lb-${index + 1}', '${player.id}', 'seed-t-completed', 'seed-result-${index + 1}', NULL, ${result.kills}, ${result.points - result.kills > 0 ? result.points - result.kills : 0}, ${result.points}, '${dateOnly(-4)}', '${now}');`
  );
  statements.push(
    `INSERT INTO notifications (id, user_id, title, body, type, link, read_at, created_at)
     VALUES ('seed-note-${index + 1}', '${player.id}', 'Results published', 'Final standings for Midnight Mayhem are live.', 'success', '/matches/midnight-mayhem-solo', NULL, '${now}');`
  );
});

statements.push(
  `INSERT INTO homepage_banners (id, title, subtitle, image_url, cta_label, cta_href, badge, active, sort_order, created_at, updated_at)
   VALUES
     ('seed-banner-1', 'Season One is live', 'Solo, duo and squad lobbies every week with verified payouts.', '/images/hero-arena.jpg', 'Browse tournaments', '/matches', 'TMT Season 01', 1, 0, '${now}', '${now}');`
);

const sql = `-- generated by scripts/seed.mjs (local development only)\n${statements.join("\n")}\n`;
const target = resolve("scripts/.seed.generated.sql");
mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, sql, "utf8");

console.log("Seeding local D1 database…");
execFileSync(
  "npx",
  ["wrangler", "d1", "execute", "DB", "--local", "--file", target, "--config", "wrangler.dev.jsonc"],
  { stdio: "inherit" }
);

console.log("\n✔ Demo data ready. Player logins (email / password):");
for (const player of players) console.log(`  ${player.email}  /  ${password}`);
console.log("\nNo administrator was created. Open /setup to create the first Super Admin.");
