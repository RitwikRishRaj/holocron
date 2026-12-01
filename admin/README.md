# HOL0CRON Control (admin)

Staff app for HOL0CRON. It shares the database of `../applicants`, and migrations live and run there.

```sh
npm ci
cp .env.example .env.local            # same DATABASE_URL as applicants
(cd ../applicants && npm run db:migrate)
node --env-file=.env.local --import tsx scripts/superadmin.ts <your-name>   # prints your 6-digit PIN; rerun to reset it
npm run dev                            # http://localhost:3001
npm test
```

Sign in with the username and the 6-digit PIN.

| Role | Sees |
| --- | --- |
| superadmin (one, created only by the script, cannot be changed or removed from the UI) | everything |
| admin | everything: staff accounts and roles, registrations (view, export, revoke), evaluation, check-in |
| evaluator | overview, evaluation, leaderboard |
| receptionist | overview, check-in (camera QR scan) |

Roles combine: an account can be, for example, evaluator + receptionist. Pages outside an account's roles render blank. Every server action re-checks the role.

Admins create accounts from the Staff page: they type the username (3–40 letters, digits or hyphens, stored lowercase) and the 6-digit PIN is generated and shown once. Removing an account deactivates it (its check-in history is kept) and ends its sessions.

The camera needs HTTPS on phones (`localhost` is exempt). For testing on a phone over the LAN, use `npx next dev -p 3001 --experimental-https` or deploy behind TLS.

## UI

Tailwind CSS 4 with a shadcn layout (`components.json`, `components/ui`, `lib/utils.ts`). The dashboard chrome is `components/ui/app-dashboard-shell.tsx` (sidebar, drawer on narrow screens, KPI cards, chart); `app-dashboard-shell-utils/app-block-kit.tsx` holds its primitives. Colours are the `--bjork-*` / `--blk-*` tokens in `app/globals.css` and are independent of the applicants site. Fonts: Geist, Geist Mono, Instrument Serif (headings).

Capacity: the first 100 active teams (sign-up order) are confirmed; later teams are waitlisted and check-in refuses them. Revoking a confirmed team promotes the next one. The rule lives in the `team_standing` view (`../applicants/migrations/005_team_standing.sql`); to change the cap, add a migration that replaces the view and update `WAITLIST_CAP` in `lib/ops.ts` (display text).
