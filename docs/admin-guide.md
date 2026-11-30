# Admin guide

Operating manual for the TMT OFFICIAL free-match MVP.

## 1. First run

1. Deploy (or start locally) and open `/setup`.
2. Create the Super Admin using a strong password. The setup route disables itself once an account exists.
3. Configure support email, social links, response-time copy and announcement banner in **Settings**.
4. Add real homepage banners, YouTube videos and sponsor details under **Content**. Empty sections stay hidden.

## 2. Roles

| Role | Use |
| --- | --- |
| Super Admin | Role assignment, settings and all operations |
| Admin | Players, teams, tournaments, results and content |
| Tournament Manager | Tournaments, rooms and results |
| Player | Own profile, team, registrations and room access |
| Payment Manager | Reserved for a future payment release; payment queue is currently disabled |

Keep at least one active Super Admin account and preferably a second trusted administrator.

## 3. Running free tournaments

**Create:** Tournaments → **Create a new tournament**. Configure title, solo/duo/squad format, map, slots, match date/time (IST), registration deadline, prize pool, rules, optional banner and homepage feature.

**Entry fee:** All tournaments must be free. The admin form sets the entry fee to ₹0, and the server rejects any attempt to create or update a paid tournament.

**Registration:** Players register for solo events directly. Duo/squad leaders create a team, invite players and register the team when the roster meets the format requirement. Free registrations confirm instantly and receive a slot, subject to available capacity.

**Close the lobby:** Set status to `full` when slots are taken and `live` at match time. Registration is rejected server-side when the event is not accepting registrations or its deadline has passed.

**Match room:** Open the tournament, enter Room ID, password and optional instructions, then publish. Confirmed participants can reveal credentials; each reveal is audited.

**Results:** Results → choose the tournament → enter placement and kills per participant → **Publish results**. Publication updates leaderboard windows and notifies players.

**Cancellation:** Set the tournament to `cancelled`. Players can cancel eligible registrations before the match goes live; the slot is released and the cancellation is audited.

## 4. Players and teams

- Search player accounts, inspect registrations, suspend abusive accounts and manage staff roles.
- Review team rosters, remove members and disqualify teams when rules are breached.
- Players manage teams under `/team`: create, invite by email, accept/decline and maintain their roster.
- Team size is enforced by format and a player may only belong to one team per tournament.

## 5. Content and settings

- **Content:** Homepage banners, YouTube videos and sponsors. Sponsor sections appear only when sponsor records exist.
- **Settings:** Support email, social links, announcement text and registration pause control.
- Payment settings and payment review are intentionally hidden while only free matches are conducted.

## 6. Audit logs

Audit logs record privileged actions, result publication, room edits, credential views, settings changes and player suspensions. Treat the log as evidence; do not delete or hand-edit entries.

## 7. Common tasks

| Task | Where |
| --- | --- |
| Create or schedule a free match | Tournaments |
| Pause new registrations | Settings |
| Add a homepage banner or video | Content |
| Add sponsor details | Content → Sponsors |
| Review teams and rosters | Teams |
| Publish results | Results |
| Investigate a room credential reveal | Audit logs |

## 8. Future payment release

Paid tournaments, UPI collection, proof uploads, payment review, refunds and gateway integration are out of scope for the current MVP. Payment-related code and database structures are retained for a separately planned future release. Do not collect money or advertise paid entries until that release is implemented, tested and explicitly enabled.
