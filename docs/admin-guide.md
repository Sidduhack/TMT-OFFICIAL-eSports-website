# Admin guide

Operating manual for the TMT OFFICIAL tournament crew. Everything here runs on the live database —
there are no demo toggles.

---

## 1. First run

1. Deploy (or start locally) and open `/setup`.
2. Enter your name, email and a strong password. This creates the **Super Admin**.
   `/setup` self-destructs once any user exists, so do not delay this step on a public host.
3. Sign in, open **Settings** and set:
   - UPI handle and account name players must pay (used on every payment panel)
   - Support email, WhatsApp/Telegram links, response-time copy
   - Announcement banner text (empty = hidden)
4. Open **Content** and add real homepage banners, YouTube videos and sponsors. Nothing is
   pre-populated — an empty section simply does not render.

---

## 2. Roles

Grant roles from **Players → open a player → Role**.

| Role | Use it for |
| --- | --- |
| Super Admin | You. Role assignment, settings, everything else |
| Admin | Community leads who also handle users and content |
| Tournament Manager | Lobby hosts: tournaments, rooms, results |
| Payment Manager | Finance only: the payment queue |
| Player | Default for everyone who registers |

The last Super Admin cannot be demoted or deleted. Practically: keep at least two.

---

## 3. Running a tournament

**Create:** Tournaments → *Create a new tournament*. Title, format (solo/duo/squad), map, slots,
match date/time (IST), registration deadline, entry fee, prize pool, rules (one per line), optional
banner, optional homepage feature.

**Publish the registration:** set status to `registration_open`. Statuses move
`draft → upcoming → registration_open → full → live → completed`; `cancelled` is terminal.

**Free events** confirm instantly and assign the next free slot. **Paid events** create a
`pending_payment` registration; the player uploads proof and waits for verification.

**Close the lobby:** set `full` when slots are gone, `live` at match time. Registration is refused by
the server for any status other than `registration_open`, even if a stale page still shows the button.

**Match room:** on the tournament page, fill Room ID, password and optional instructions, tick
*Published* and save. Players see a locked card until published; confirmed participants can then
reveal it (each reveal is audited).

**Results:** Results → choose the tournament → enter placement and kills per participant →
*Publish results*. Publication writes `match_results`, updates the leaderboard windows and notifies
players. Unpublishing removes the leaderboard contribution.

**Cancelling:** set `cancelled` and reject/refund any pending payments. Confirmed players are
notified; the roster stays on record.

---

## 4. Payment verification policy

Open **Payments** (badge shows the queue size). Each card shows player, tournament, amount, UPI
reference, submission time and a private proof screenshot.

Approve only when **all** of these hold:

1. Amount matches the entry fee exactly.
2. The UPI reference on the screenshot matches the reference the player submitted.
3. The payment is not already used by another registration (the app blocks the same reference twice,
   but eyeball the timestamp).
4. The handle is the one in Settings — not a look-alike.

- **Approve** → slot assigned, registration `confirmed`, player notified.
- **Reject** → reason recorded, player notified, they may resubmit.
- **Refund** → use after money has been returned outside the app; the slot is freed and the record
  kept for accounting.

Never approve on a promise to pay later, and never edit a proof file. The queue is append-only
history; a wrong approval is fixed with a refund, not a delete.

---

## 5. Players and teams

- **Players:** search, inspect registrations and payment history, suspend abusive accounts
  (`suspended` blocks login and room access), reset a forgotten password by issuing a reset link.
- **Teams:** view rosters, remove members, disqualify a team for rule breaches. Team size is enforced
  per format (solo 1, duo 2, squad 4–5).
- Players manage their own teams under `/team`: create, invite by email, accept/decline.

---

## 6. Results and leaderboards

Kills and placement produce points through the scoring rules in `src/lib/queries.ts`. Publishing
results recalculates the daily / weekly / monthly / all-time leaderboard rows for the affected
players. If a leaderboard looks wrong, republish the tournament's results — do not hand-edit rows.

---

## 7. Audit logs

**Audit logs** records every privileged action: role changes, payment decisions, result
publication, room edits, credential views, settings changes, player suspensions. Each entry stores
actor, action, target, metadata, IP and user agent. Treat it as evidence: it is append-only and the
app never deletes rows.

Use it to answer: who approved this payment, when was this room revealed and by whom, who changed
this player's role.

---

## 8. Common tasks

| Task | Where |
| --- | --- |
| Change the UPI handle | Settings |
| Add a homepage banner / YouTube video / sponsor | Content |
| Feature a tournament on the homepage | Tournament form → *Feature this tournament* |
| Read a contact message | Overview → inbox |
| Reset a player's password | Players → player → send reset |
| Take a lobby offline | Tournament → status `cancelled`, reject pending payments |
| Investigate a credential leak | Audit logs → filter `room_credentials_viewed` |

---

## 9. Escalation checklist

If a room code leaks: change the room password immediately, notify confirmed participants through
Notifications, check audit logs for who revealed it and when, and disqualify the account that shared
it if evidence is clear.

If a payment dispute appears: the screenshot, reference, actor and decision timestamp are all in the
payment record and audit log — export them before changing anything.
