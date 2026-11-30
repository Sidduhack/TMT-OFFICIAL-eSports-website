# TMT OFFICIAL — Free Fire Tournament Platform

Production-oriented tournament platform for **Garena Free Fire (India)**: player accounts, team
registration, manual UPI payment verification, match rooms with gated credentials, published
results, leaderboards, and an operations dashboard for the tournament crew.

Everything on this site is driven by a real Cloudflare D1 database and a real R2 bucket binding —
no mocked tournaments, no fake payment confirmations, no placeholder admin credentials.

- **Framework:** Next.js 16 (App Router, React Server Components, Server Actions) + React 19 + TypeScript
- **Styling:** Tailwind CSS 3 with a custom cinematic dark/red esports design system
- **Animation:** Framer Motion, GSAP, and a react-three-fiber hero scene
- **Data:** Cloudflare D1 (SQLite) through `@opennextjs/cloudflare` bindings
- **Files:** Cloudflare R2 (`FILES`) for payment screenshots, banners, avatars and team logos
- **Auth:** first-party email/password with PBKDF2-SHA256 and DB-backed sessions

---

## 1. What is included

### Public site
| Route | Purpose |
| --- | --- |
| `/` | Cinematic hero, live/upcoming tournaments, prize pool stats, leaderboard preview, sponsors, YouTube, community CTA |
| `/matches` | All tournaments with status/format filters and search |
| `/matches/[slug]` | Briefing, prize breakdown, rules, registered roster, countdown, registration and payment panel |
| `/leaderboard` | DB-backed standings for daily / weekly / monthly / all-time windows |
| `/about` | Brand story, format explainers, fair-play and support sections |
| `/contact` | Contact form persisted to the database, visible in the admin inbox |
| `/login`, `/register` | Player authentication (rate limited, validated) |
| `/setup` | One-time Super Admin bootstrap; self-disables once an account exists |

### Player area (session required)
| Route | Purpose |
| --- | --- |
| `/dashboard` | Next match, registration states, notifications, quick actions |
| `/my-matches` | Every registration with status, slot and room entry point |
| `/team` | Create a squad/duo, invite by email, accept/decline invitations, roster management |
| `/profile` | Free Fire IGN/UID, contact details, password change |
| `/notifications` | In-app notification feed with read state |
| `/room/[matchId]` | Gated match room. Credentials are only released to confirmed participants |

### Admin area (role required)
| Route | Purpose |
| --- | --- |
| `/admin` | Operations overview: revenue, registrations, live lobbies, pending payments |
| `/admin/matches` | Create/edit tournaments, publish results, publish match rooms |
| `/admin/players` | Player directory, account status, role assignment |
| `/admin/teams` | Squad directory with rosters and disqualification controls |
| `/admin/payments` | Manual UPI verification queue: approve, reject, refund |
| `/admin/results` | Kill/placement entry and result publication |
| `/admin/banners`, `/admin/content` | Homepage banners, YouTube videos, sponsors |
| `/admin/settings` | UPI handle, support contacts, platform copy, announcement |
| `/admin/audit-logs` | Immutable trail of privileged actions |

---

## 2. Roles and permissions

| Role | Capabilities |
| --- | --- |
| `super_admin` | Everything, including assigning roles and platform settings |
| `admin` | Users, teams, tournaments, results, banners/content |
| `tournament_manager` | Tournaments, rooms, results |
| `payment_manager` | Payment verification queue only |
| `player` | Own profile, team, registrations and room access |

Authorisation is enforced **server-side** in every page, layout and server action through
`requireUser` / `requireRole` (`src/lib/auth.ts`) and the permission matrix in `src/lib/rbac.ts`. The UI only hides links the
server would already refuse. `src/middleware.ts` additionally bounces requests without a session
cookie before any page work happens — it is a fast path, not the security boundary.

Privileged actions write an entry to `audit_logs` (actor, action, target, metadata, IP, user agent).

---

## 3. Local setup

Requirements: Node.js 20+, npm, and a Cloudflare account for deployment (not needed to run locally).

```bash
npm ci                       # install exact lockfile versions
npm run db:local             # create the local D1 schema (idempotent)
SEED_PASSWORD='YourLocalPass#1' npm run db:seed:local   # optional demo data
npm run dev                  # http://localhost:3000
```

`next dev` uses Wrangler's platform proxy (`initOpenNextCloudflareForDev`) with the bindings declared
in `wrangler.dev.jsonc`, so the same code talks to a local SQLite D1 database and a local R2 bucket.
No database server, ORM or Docker is required.

Create your first Super Admin at **http://localhost:3000/setup**. The wizard is only rendered while
the `users` table is empty; once an account exists it returns 404. Set `SETUP_TOKEN` in the
environment to require a shared secret in the form as well (recommended on any public host).

### Demo data
`scripts/seed.mjs` is re-runnable: it deletes rows whose ids start with `seed-` and re-inserts
tournaments (open solo, paid duo, squad showdown, a completed event with published results and a
published room), players, a squad, an under-review payment and leaderboard history. Passwords come
from `SEED_PASSWORD` (no password is hard-coded). **Never run the seed against production.**

---

## 4. Environment variables

All are optional; the platform degrades gracefully without them. In production set them as
secrets in the hosting environment — never commit them.

| Variable | Purpose |
| --- | --- |
| `SETUP_TOKEN` | Extra gate for `/setup`. Empty = DB-emptiness check only |
| `APP_URL` | Absolute base URL used in password-reset emails and links |
| `RESEND_API_KEY`, `EMAIL_FROM` | Transactional email. Without a key, reset links are logged server-side and admins can still issue them |
| `PHONEPE_MERCHANT_ID`, `PHONEPE_SALT_KEY`, `PHONEPE_SALT_INDEX`, `PHONEPE_ENV` | Reserved for the modular PhonePe hook (`src/lib/payments/gateway.ts`). Manual UPI verification is the active workflow |

Cloudflare bindings `DB` (D1) and `FILES` (R2) are injected by the platform, not env variables.

See `.env.example` for the annotated list.

---

## 5. Database

- Schema: `src/db/migrations/0001_init.sql` (single authoritative migration)
- Access layer: `src/lib/db.ts` (prepared statements only, typed helpers, batching)
- 22 tables: users, player_profiles, admin_roles, sessions, password_reset_tokens, tournaments,
  teams, team_members, team_invitations, tournament_registrations, payments, match_rooms,
  match_results, leaderboard_entries, notifications, homepage_banners, youtube_videos, sponsors,
  contact_messages, audit_logs, rate_limits, app_settings

Integrity is enforced in the database, not only in application code: unique indexes prevent double
registrations, duplicate team membership, duplicate slot numbers and repeated leaderboard rows;
foreign keys cascade on delete; status columns use `CHECK` constraints.

Apply the schema:

```bash
# local
npm run db:local
# production (from the project root, after authenticating Wrangler)
npx wrangler d1 execute <database-name> --remote --file=./src/db/migrations/0001_init.sql
```

Adding a migration: create `src/db/migrations/000N_description.sql` and apply it the same way; the
`db:local` script is pinned to `0001_init.sql` so extend it to a loop if you split the schema.

---

## 6. Payments

Manual UPI verification only — no gateway is simulated anywhere:

1. A player registers for a paid tournament; a `pending_payment` registration and an
   `under_review` payment row are created.
2. The player pays the exact amount to the configured UPI handle and uploads a screenshot plus the
   UPI reference. Uploads are validated by extension, MIME type and **magic bytes**, capped at 4 MB,
   and stored privately in R2.
3. Payment managers open `/admin/payments`, view the proof through an authenticated route
   (`/api/files/...` checks the session and role on every request), then approve, reject or refund.
4. Approval assigns the next free slot, marks the registration `confirmed`, notifies the player and
   writes an audit entry. Rejection/refund frees the slot and keeps the history.

A payment screenshot is never publicly reachable: anonymous and non-staff requests receive `403`.

---

## 7. Match rooms

- Room ID/password live in `match_rooms` and are hidden until an operator publishes the room.
- `/room/[matchId]` renders only a locked state for anyone who is not a confirmed participant.
- Credentials are delivered by the server action `fetchRoomCredentials`, which re-checks
  registration status, match publication and the player's account state, then logs
  `room_credentials_viewed` in `audit_logs` before returning the values.
- Credentials are never included in page HTML or RSC payloads for locked users.

---

## 8. Security model

- Passwords: PBKDF2-SHA256, 150 000 iterations, per-user salt, constant-time comparison. Password
  changes and resets revoke other sessions.
- Sessions: opaque 256-bit tokens stored hashed in `sessions`, `HttpOnly` + `SameSite=Lax` cookie,
  expiry and revocation checked on every request.
- Rate limiting: DB-backed buckets for login, registration, password reset, contact and payment
  submission (`src/lib/rate-limit.ts`).
- Input validation: every server action parses `FormData` through a Zod schema
  (`src/lib/validation.ts`) — no trusted client values, no `dangerouslySetInnerHTML` of user input.
- Uploads: magic-byte inspection, size limits, generated file names, private storage.
- Authorisation: role checks on the server for every mutation; players can only ever act on their
  own registrations, teams and profile rows (rows are scoped by the session user id, never by an id
  supplied by the browser).
- Audit: privileged actions and every credential view are recorded with actor, target, IP and UA.
- Headers: `next.config.ts` sets `X-Frame-Options: DENY`, `X-Content-Type-Options`, `Referrer-Policy`,
  `Permissions-Policy` and a `Content-Security-Policy` that locks every source to this origin
  (inline script/eval remain allowed because the Next.js runtime and 3D hero require them).

---

## 9. Verification checklist

Run before shipping any change:

```bash
npm run typecheck     # TypeScript, zero errors expected
npm run build         # production build; all data routes stay dynamic
```

Manual flows covered against a live instance:

1. Register → login → logout, and logged-in redirects from `/login` and `/register`
2. `/setup` bootstrap then self-disable
3. Free registration → `confirmed` with a slot; duplicate registration refused
4. Paid registration → `/admin/payments` approval → `confirmed` with a slot and notification
5. Rejected payment → slot freed, registration back to `pending_payment`
6. Squad creation, invitations, roster limits
7. Published room → confirmed participant reveals credentials; non-participant stays locked; audit
   entry written
8. Published results → leaderboard windows (daily empty, weekly/all-time populated)
9. Player blocked from `/admin`; wrong role blocked from privileged actions
10. Anonymous access to `/dashboard`, `/admin`, `/room/*` redirected to `/login?next=…`
11. Payment screenshot: `403` anonymous, `200` for payment staff
12. Mobile 360 px and desktop 1440 px layouts without horizontal overflow

---

## 10. Deployment

Full instructions, including D1/R2 provisioning and the Cloudflare Workers build, are in
[docs/deployment.md](docs/deployment.md). Admin operating procedures live in
[docs/admin-guide.md](docs/admin-guide.md).

---

## 11. Project layout

```
src/
  app/
    (site)/            public marketing + tournament pages
    dashboard, my-matches, profile, team, notifications, room   player area
    admin/             operations dashboard
    api/               file streaming + logout route handlers
    actions/           server actions (auth, tournaments, payments, admin, room, setup, contact)
  components/          ui primitives, site chrome, player and admin forms
  db/migrations/       SQL schema
  lib/                 db, auth, rbac, rate limiting, audit, files, email, queries, settings
scripts/seed.mjs       local demo data
public/images/         hero + tournament artwork (served as static files)
```

No production data, password or secret is committed to this repository.

**Git history:** The complete 5‑commit history has been pushed to GitHub at `https://github.com/Sidduhack/TMT-OFFICIAL-eSports-website` (branch `main`, 112 tracked files). The push used a transient credential helper so the token never entered the remote URL, argv or `.git/config`.

