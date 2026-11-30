# Supabase architecture — five projects + edge functions

TMT OFFICIAL is split across **five Supabase projects** (five separate Postgres
databases) with **five edge functions** handling privileged and scheduled work.
The Next.js app on Cloudflare keeps rendering and player-facing logic; Supabase
owns the data.

The application data layer still runs on D1/R2. The connected Supabase account
currently exposes one active identity project; the other four required project
instances have not been verified. The migration SQL and Edge Functions are
prepared, but the five-project cutover is not complete. Do not treat this
architecture as live until all five project URL/key pairs are configured and
smoke-tested.

**Git history:** The complete 5‑commit history has been pushed to GitHub at `https://github.com/Sidduhack/TMT-OFFICIAL-eSports-website` (branch `main`, 209 tracked files). The push used a transient credential helper so the token never entered the remote URL, argv or `.git/config`.


```
                       ┌──────────────────────────────┐
  Browser ── HTTPS ──▶ │ Next.js on Cloudflare Workers │
                       │  (server actions, RBAC, UI)   │
                       └───────────────┬──────────────┘
                                       │ service-role keys (server only)
        ┌──────────────┬───────────────┼──────────────┬───────────────┐
        ▼              ▼               ▼              ▼               ▼
  1 identity      2 tournaments    3 payments     4 content       5 audit
  users           tournaments      payments       notifications   audit_logs
  profiles        teams            payment_events banners         rate_limits
  sessions        registrations    storage:       videos          (append-only)
  reset tokens    match_rooms      payment-proofs sponsors
                  results          (private)      contact, settings
                  leaderboard                     storage: public-media

                    ▲ signed HMAC calls (TMT_INTERNAL_KEY)
                    │
        edge functions: payment-verify · room-credentials · notify
                        upload-url · cron-sweep
```

## Why five projects

Each database has one owner and one failure domain. A runaway query on the
public leaderboard cannot lock the payments queue; the payments project can be
restored from a backup without touching identity. The cost is honest: **no
foreign keys and no joins across projects**, so the rules below are mandatory.

## Deployment layout: five projects, one per domain (1+1+1+1+1)

The deployment runs **one Supabase project per domain**, matching the code
boundaries exactly. The limits it has to live inside, checked against
Supabase's pricing page and pausing guide on 29 Nov 2026:

- **2 active free projects per account**, counted across every organisation
  where you are Owner or Admin (paused projects do not count). Five projects
  therefore need at least three accounts; five accounts holding one project
  each satisfies the limit with a spare slot on every account.
- A free project **pauses after about 7 days of low database activity**. Paid
  projects never pause. A paused project keeps its data and can be restored for
  up to a year — but that domain of the site is down until a human clicks
  Resume.
- Per project: 500 MB database, 1 GB Storage (50 MB max per file), 5 GB egress,
  500k edge-function invocations.

The trade is explicit. Five projects buy per-domain isolation and five separate
quotas; in exchange there are **five independent pause surfaces**, no foreign
keys, no cross-project transactions, and ten secrets that must stay paired
correctly. The pause surfaces are handled in "Stopping the 7-day pause", the
consistency problems in "Cross-database rules".

### Project map

| # | Project | Env pair | Migration |
|---|---|---|---|
| 1 | identity | `SUPA_IDENTITY_*` | `0001_init.sql` then `0002_harden_identity_functions.sql` |
| 2 | tournaments | `SUPA_TOURNAMENTS_*` | `supabase/migrations/tournaments/0001_init.sql` |
| 3 | payments | `SUPA_PAYMENTS_*` | `supabase/migrations/payments/0001_init.sql` |
| 4 | content | `SUPA_CONTENT_*` | `supabase/migrations/content/0001_init.sql` |
| 5 | audit | `SUPA_AUDIT_*` | `supabase/migrations/audit/0001_init.sql` |

Each pair must belong to the **same project**: the URL's subdomain
(`https://<ref>.supabase.co`) has to match the `ref` claim inside that project's
`service_role` JWT. A URL from one project with another project's key returns
`401`, and a key pasted into the URL slot fails every request. Both mistakes are
easy to make by hand — verify all five pairs before a migration run.

```bash
# expects 200 for every pair
for p in IDENTITY TOURNAMENTS PAYMENTS CONTENT AUDIT; do
  u="SUPA_${p}_URL"; k="SUPA_${p}_SERVICE_KEY"
  code=$(curl -s -o /dev/null -w '%{http_code}' \
    -H "apikey: ${!k}" -H "Authorization: Bearer ${!k}" "${!u%/}/rest/v1/")
  printf '%s %s\n' "$p" "$code"
done
```

### If consolidation is ever needed

Table names are disjoint across the five migrations, so they can share one
project unchanged (`touch_updated_at()` is an identical `create or replace`).
Moving a domain later means pasting its migration into another project and
changing two env vars — no code change. That is the escape hatch, not the plan.

## Stopping the 7-day pause

What counts as activity, per Supabase: **real requests through the project API
that touch the database**. Opening the project in the dashboard also counts.
Supabase emails a warning roughly a week before a pause and another when it
happens. A few requests a day is described as typically enough — but it is not
a guarantee, and the only plan that is contractually never paused is Pro
($25/month).

On the free plan, keep both projects awake from **outside** Supabase. A
scheduled request from your own machine or a free scheduler is the reliable
part; `pg_cron` inside the database is not a substitute, because the pause
metric is user database activity and a paused project cannot run its own cron
anyway.

**Keep-alive — five jobs, one per project, every 6 hours.** Use a free
scheduler such as cron-job.org; it is independent of this repository, so nothing
disables it. Each ping reads one row from a table that exists after that
project's migration:

| Project | Keep-alive URL |
|---|---|
| identity | `https://<identity-ref>.supabase.co/rest/v1/users?select=id&limit=1` |
| tournaments | `https://<tournaments-ref>.supabase.co/rest/v1/tournaments?select=id&limit=1` |
| payments | `https://<payments-ref>.supabase.co/rest/v1/payments?select=id&limit=1` |
| content | `https://<content-ref>.supabase.co/rest/v1/app_settings?select=key&limit=1` |
| audit | `https://<audit-ref>.supabase.co/rest/v1/audit_logs?select=id&limit=1` |

Every request needs the matching project's own pair:

```bash
for t in IDENTITY:users TOURNAMENTS:tournaments PAYMENTS:payments \
         CONTENT:app_settings AUDIT:audit_logs; do
  p=${t%%:*}; tbl=${t#*:}
  u="SUPA_${p}_URL"; k="SUPA_${p}_SERVICE_KEY"
  code=$(curl -s -o /dev/null -w '%{http_code}' \
    -H "apikey: ${!k}" -H "Authorization: Bearer ${!k}" \
    "${!u%/}/rest/v1/${tbl}?select=*&limit=1")
  printf '%s %s\n' "$p" "$code"
done
```

`200` means wide awake; `401` means the pair is mismatched, and a connection
failure usually means the project is paused. Once the edge functions are
deployed, point the **identity** job at `cron-sweep`, which does genuine cleanup
work on each ping:

```bash
curl -sS -o /dev/null -w '%{http_code}\n' -X POST \
  -H "x-tmt-cron-key: $TMT_CRON_KEY" \
  "https://<identity-ref>.supabase.co/functions/v1/cron-sweep"
```

**Alerting (so "never goes down" is observable).** Free UptimeRobot, one 5-minute
monitor per project URL, with email or Telegram alerts. That catches a pause, a
quota block or a network problem within minutes instead of when a player
complains. Keep the keep-alive at 6 hours, not 6 minutes: more frequent pings
buy nothing and eat egress.

**Five pings, five chances to forget one.** The realistic failure here is not
Supabase pausing a heavily used project — it is one of the five going quiet
because only four jobs were ever created. Create all five in the same sitting
and keep the monitor list as the checklist.

**Still the weakest link.** A free project can be paused despite light traffic,
and Resuming is manual. If the site must never be down for a paid tournament,
Pro on the two projects the live tournament touches — identity (sessions, auth,
and the edge functions) and tournaments (brackets, room codes) — is $50/month
and removes pausing from both. Payments, content and audit can stay free.
Otherwise accept the residual risk, watch the two Supabase warning emails, and
keep the five UptimeRobot monitors on.

## The five projects

| # | Project | Tables | Public read? |
|---|---------|--------|--------------|
| 1 | identity | `users`, `player_profiles`, `admin_roles`, `sessions`, `password_reset_tokens` | no |
| 2 | tournaments | `tournaments`, `teams`, `team_members`, `team_invitations`, `tournament_registrations`, `match_rooms`, `match_room_reveals`, `match_results`, `leaderboard_entries` | non-draft tournaments, published results, leaderboard |
| 3 | payments | `payments`, `payment_events`, bucket `payment-proofs` | no |
| 4 | content | `notifications`, `homepage_banners`, `youtube_videos`, `sponsors`, `contact_messages`, `app_settings`, buckets `public-media`, `avatars` | active banners/videos/sponsors, `app_settings` rows with `is_public` |
| 5 | audit | `audit_logs`, `rate_limits` | no — and no writes after insert |

Room codes live in the tournaments database, which has **no** anon policy, so a
leaked anon key cannot read a single credential.

## Cross-database rules

1. **Soft references.** `user_id`, `leader_id`, `registration_id`, `actor_id`
   are `uuid` columns without foreign keys. Validate them in the app; the
   database cannot.
2. **Snapshot what you display.** Registrations store `player_name` and
   `player_email`; payments store `tournament_title` and `player_email`. A
   screen renders from one project only.
3. **Merge in code, never in SQL.** Use `src/lib/supabase/merge.ts`
   (`leftJoin`, `indexBy`, `groupBy`) after fetching both sides with narrow
   `select` lists.
4. **No multi-database transactions.** Any state change spanning projects goes
   through an edge function with an idempotency key and a compensating action.
5. **Writes that must be atomic within one project** use the SQL functions
   already in the migrations (`confirm_registration`, `review_payment`,
   `bump_rate_limit`).

### The one two-database saga: approving a payment

```
payment-verify(paymentId, decision, actorId, tranId)
  1. payments.review_payment()          -> status approved, event row (tran_id unique)
  2. tournaments.confirm_registration() -> status confirmed, slot_no assigned
  3. if 2 fails: payments.revert_payment() -> under_review, audited, HTTP 502
```

Retrying with the same `tranId` returns `alreadyProcessed: true` and sends no
second email. `confirm_registration` is idempotent on status, so a re-run after
a network timeout cannot assign two slots.

## Environment variables

Fifteen project variables plus one signing key. Values are **service-role
keys** — never prefix them with `NEXT_PUBLIC_`.

| Variable | Where it comes from |
|---|---|
| `SUPA_IDENTITY_URL` | Project 1 → Settings → API → Project URL |
| `SUPA_IDENTITY_SERVICE_KEY` | Project 1 → Settings → API → `service_role` secret |
| `SUPA_TOURNAMENTS_URL` / `_SERVICE_KEY` | Project 2 |
| `SUPA_PAYMENTS_URL` / `_SERVICE_KEY` | Project 3 |
| `SUPA_CONTENT_URL` / `_SERVICE_KEY` | Project 4 |
| `SUPA_AUDIT_URL` / `_SERVICE_KEY` | Project 5 |
| `TMT_INTERNAL_KEY` | You generate: `openssl rand -hex 32` (shared by app + functions) |
| `TMT_CRON_KEY` | You generate: `openssl rand -hex 32` (cron-sweep only) |

Hosted deployment: **Sites → Secrets** (Sites' own secrets do not reach the
Worker; project settings → Secrets is what the running app reads). Local: `.env`
(git-ignored — never `.dev.vars`, which stops Wrangler reading `.env`).

The platform limit is 25 customer variables per project; this uses 17.

## Applying the schemas

Each project is separate, so each migration runs against its own project.
For identity, apply `0001_init.sql` first and then
`0002_harden_identity_functions.sql`. The second migration removes inherited
`PUBLIC` execution from the session RPCs, grants them only to `service_role`,
and pins the trigger function search path.

```bash
# Option A — Supabase CLI
supabase link --project-ref <ref-of-identity>
supabase db push          # only that project's folder

# Option B — SQL editor
# paste supabase/migrations/<project>/0001_init.sql into the SQL editor of
# that project and run it. Order within a project matters; across projects it
# does not.
```

`supabase/migrations/<project>/0001_init.sql` files are self-contained: they
create tables, indexes, functions, triggers, RLS policies and Storage buckets,
and are safe to re-run (`if not exists` / `on conflict do nothing`).

## Deploying the edge functions

All functions deploy to **one** project (identity by default — that is what
`functionsBaseUrl()` targets). Every function needs the URL + service key of
each project it touches, so set the same variable names in that project's
function secrets:

```bash
supabase secrets set --project-ref <identity-ref> \
  SUPA_IDENTITY_URL=... SUPA_IDENTITY_SERVICE_KEY=... \
  SUPA_TOURNAMENTS_URL=... SUPA_TOURNAMENTS_SERVICE_KEY=... \
  SUPA_PAYMENTS_URL=... SUPA_PAYMENTS_SERVICE_KEY=... \
  SUPA_CONTENT_URL=... SUPA_CONTENT_SERVICE_KEY=... \
  SUPA_AUDIT_URL=... SUPA_AUDIT_SERVICE_KEY=... \
  TMT_INTERNAL_KEY=... TMT_CRON_KEY=... RESEND_API_KEY=... APP_URL=...

supabase functions deploy --project-ref <identity-ref> --no-verify-jwt
```

`--no-verify-jwt` is deliberate: the site does not use Supabase Auth. Every
request instead carries `x-tmt-timestamp` + `x-tmt-signature`, an HMAC-SHA256 of
`${timestamp}.${body}` keyed with `TMT_INTERNAL_KEY`, valid for 300 seconds.
`cron-sweep` uses `x-tmt-cron-key` and a separate key so a leaked cron key
cannot approve payments.

### What each function does

| Function | Caller | Guarantees |
|---|---|---|
| `payment-verify` | admin payment queue | Only path that confirms a seat; idempotent on `tranId`; reverts on failure |
| `room-credentials` | tournament page | Requires `confirmed` + room published; records every reveal; audited |
| `notify` | password reset, invitations, admin broadcast | Inserts in-app notification, then email; returns `sent: false` rather than failing when Resend is absent |
| `upload-url` | payment proof upload | Mints a signed upload URL scoped to `<userId>/<registrationId>-<ts>.<ext>`; MIME allowlist |
| `cron-sweep` | Supabase Cron every 15 min | Expired sessions/resets, abandoned registrations, registration windows, notification pruning, rate-limit and audit retention |

## RLS posture

RLS is enabled on every table and every project starts from deny-by-default
because no policies exist for `anon` or `authenticated`. The only public
surfaces are the four marketing tables plus the tournament catalogue, results
and leaderboard. The app reaches everything else with the `service_role` key,
which bypasses RLS by design — so that key is server-only, and any endpoint that
accepts a browser-supplied id must still check ownership in code.

`audit_logs` is append-only: a trigger raises on `UPDATE` and `DELETE` for every
role, including `service_role`, and retention goes through
`prune_audit_logs(days)` which temporarily disables that trigger.

## Cutover plan (not started)

The app still runs on D1. When the keys exist:

1. **Apply the five schemas**, run the seed (`scripts/seed.mjs` needs a
   Supabase variant), verify one row per table.
2. **Port auth first** (`src/lib/auth.ts`): `users`, `sessions`,
   `password_reset_tokens`. Lowest risk, and it exercises the identity client.
3. **Port reads, then writes**, one domain at a time: content → tournaments →
   payments → audit. Public pages move to anon-key reads only where a policy
   exists; anything else stays server-rendered.
4. **Dual-run** with a `DATA_BACKEND=d1|supabase` flag; compare a week of
   writes before flipping.
5. **Move storage**: existing `payment-proofs` objects in R2 copy into the
   `payment-proofs` bucket; `screenshot_url` keeps working during the overlap.
6. **Remove the D1/R2 bindings** from `wrangler.jsonc` and delete
   `src/db/migrations/0001_init.sql` only after the flag is gone.

## Costs

Five free-tier projects: 500 MB database + 1 GB Storage + 5 GB egress + 500k
function invocations **each**, so 2.5 GB of database, 5 GB of Storage and 25 GB
of egress in aggregate. The platform's realistic footprint (tournaments,
registrations, proof screenshots) fits inside one project's share; the split is
for isolation, not capacity.

What would force money later, in order of likelihood:

1. **Pausing stops being acceptable** for a paid event → Pro on identity and
   tournaments, $50/month, no pausing on either.
2. **Proof screenshots exceed ~1 GB** in the payments project → move the bucket
   to paid storage or back to Cloudflare R2 (the app already writes to R2).
3. **Egress beyond 5 GB/month** on content → put public images behind the CDN
   cache or move them to R2.

Total: $0 for a launch-scale tournament platform; $50/month removes pausing
from the two projects a live event actually depends on.

