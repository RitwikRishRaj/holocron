# HOL0CRON Control (admin)

Staff app for HOL0CRON. It shares the database of `../applicants`, and migrations live and run there.

```sh
npm ci
cp .env.example .env.local            # same DATABASE_URL as applicants
(cd ../applicants && npm run db:migrate)
node --env-file=.env.local --import tsx scripts/superadmin.ts <your-name>   # creates or promotes that account and prints a new 6-digit PIN; rerun to reset it
npm run dev                            # http://localhost:3001
npm test
```

Sign in with the username and the 6-digit PIN.

| Role | Sees |
| --- | --- |
| superadmin (any number, created or promoted only by the script, cannot be changed or removed from the UI) | everything, plus admitting a team from the waitlist and deleting a team |
| admin | everything: staff accounts and roles, registrations (view, export, revoke), evaluation, check-in |
| evaluator | overview, evaluation, leaderboard |
| receptionist | overview, check-in (camera QR scan) |

Roles combine: an account can be, for example, evaluator + receptionist. Pages outside an account's roles render blank. Every server action re-checks the role.

Admins create accounts from the Staff page: they type the username (3–40 letters, digits or hyphens, stored lowercase) and the 6-digit PIN is generated and shown once. Removing an account deactivates it (its check-in history is kept) and ends its sessions.

The camera needs HTTPS on phones (`localhost` is exempt). For testing on a phone over the LAN, use `npx next dev -p 3001 --experimental-https` or deploy behind TLS.

## UI

Tailwind CSS 4 with a shadcn layout (`components.json`, `components/ui`, `lib/utils.ts`). The dashboard chrome is `components/ui/app-dashboard-shell.tsx` (sidebar, drawer on narrow screens, KPI cards, chart); `app-dashboard-shell-utils/app-block-kit.tsx` holds its primitives. Colours are the `--bjork-*` / `--blk-*` tokens in `app/globals.css` and are independent of the applicants site. Fonts: Geist, Geist Mono, Instrument Serif (headings).

Capacity: the first 100 active teams (sign-up order) are confirmed; later teams are waitlisted (check-in still admits them, with a warning). Revoking a confirmed team promotes the next one; a superadmin can also admit any waitlisted team by hand (Registrations → open the team → Admit), on top of the cap, with no upper limit. The rule lives in the `team_standing` view (latest: `../applicants/migrations/006_superadmins_admit_delete.sql`); to change the cap, add a migration that replaces the view and update `WAITLIST_CAP` in `lib/ops.ts` (display text).

Check-in has two halves (`event_state`, migration 010). A superadmin flips First half / Second half on the Check-in page. In the second half only teams that checked in during the first half can check in again (`second_checked_in_at`); nobody new. Registrations shows both times, filters by either, and the CSV has both.

Tickets (superadmin only): enter a team's HL- code to show a QR on screen; scanning it downloads that team's ticket from this app's public `/t/<code>` route, through a link signed with `TOKEN_SECRET` that works for 10 minutes. `lib/ticket-render.ts` is a copy of `../applicants/lib/tickets.ts` (with its fonts and logo in `public/`): change both together. Set `TOKEN_SECRET` (identical to the applicants app, or the ticket's check-in QR will not scan) and `APPLICANTS_ORIGIN` (the applicants `APP_ORIGIN`, used in that QR). Each link issued is audited as `ticket_link_issued`.

Evaluation: each submitted project is scored once on the HOLOCRON 2027 rubric (`lib/rubric.ts`: 6 categories x 3 criteria, 0-5 each, 90 max, plus a separate anti-cheating compliance result and notes). Submissions are dealt to accounts with the evaluator role so every unscored queue stays within one of every other, moving as few as possible; the rule is the `balance_evaluations()` function in `../applicants/migrations/007_submissions_evaluation.sql`, run after each submission and whenever the Evaluation page loads. Evaluators who are not admins see submissions only by number (`teams.submission_no`, migration 008); team names and codes are withheld in SQL, including on the Leaderboard. Admins and superadmins see names and get a queue only after switching on "I'm evaluating" on the Evaluation page (it adds or removes their own evaluator role; switching off hands their unscored work back). An evaluator may score any unscored project (so work moved off their queue mid-sheet still saves) but a saved score is locked: only a superadmin can review and change it (the original evaluator stays credited; the change is audited as `evaluation_modified`). The Leaderboard ranks scored teams; equal totals share a rank.
