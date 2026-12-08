# HOL0CRON — The Forbidden Archive

The public site for HOL0CRON: a Next.js app with PostgreSQL-backed three-person team registration, a cinematic SVG identity, private team recovery, collectible PNG/PDF tickets, and public privacy-preserving ticket verification.

Organizer tools (overview, registrations, revocation, staff accounts, check-in) live in the separate admin app, [`../admin`](../admin). Both apps share one database, and **this folder owns the migrations**.

## Run locally

Node 22+ and PostgreSQL 16+. Copy `.env.example` to `.env.local`, generate `TOKEN_SECRET` with `openssl rand -hex 32`, and set `DATABASE_URL` and `APP_ORIGIN`.

```sh
npm ci
npm run db:local     # optional, separate terminal: a real local PostgreSQL on port 54330, development only
npm run db:migrate   # applies migrations/NNN_*.sql in order; reads .env.local
npm run dev
```

Registration is closed by default. Confirm the email domains and approve the participation and privacy policies, then set `REGISTRATION_OPEN=true` and `POLICY_APPROVED=true`. Restart the server after changing environment variables.

## How registration works

- A team of exactly three KIIT undergraduates (years 1–4) registers in four steps. The terms and privacy notice must each be opened and scrolled to the end before their boxes can be ticked.
- There is no approval step: a team is `registered` as soon as it is saved, and its ticket is valid.
- **Capacity is 100 teams.** The first 100 active teams, in sign-up order, are confirmed. Later teams are waitlisted: their confirmation page, ticket and verify page say so, and check-in refuses them. If a confirmed team is revoked, the next waitlisted team moves up automatically. A superadmin can also admit any waitlisted team by hand, on top of the cap. The rule is the `team_standing` view (`migrations/006_superadmins_admit_delete.sql`).
- Each ticket's QR code holds `APP_ORIGIN/verify/<token>`. Scanning it only shows the team's status; organizers check teams in from the admin app.
- Project submission is at `/submit`: the team code (`HL-…`) is checked first, then a GitHub repository and a live URL are both required. Links can be replaced until the project is scored. Set `SUBMISSIONS_OPEN=true` to open it and back to `false` at the deadline.

## Supabase

Supabase is plain PostgreSQL, so only `DATABASE_URL` changes:

1. In Supabase, open **Connect** and copy a pooler connection string: the **transaction pooler** (port 6543) for serverless hosts such as Vercel, or the **session pooler** (port 5432) for an always-on server.
2. Download the SSL certificate (Project Settings → Database) and save it as `certs/supabase-ca.crt`. It is public, not a secret, and is committed.
3. Append `?sslmode=verify-full&sslrootcert=certs/supabase-ca.crt` to the URI. The certificate path is relative to the directory the app runs in. Percent-encode special characters in the password.
4. Run `npm run db:migrate` once. `002_supabase_rls.sql` turns on row-level security with no policies, so Supabase's public anon key cannot read participant data through the Data API; the app connects as the table owner and is unaffected.

## Deploy

Deploy this folder as its own project (on Vercel, set **Root Directory** to `applicants`; the admin app is a separate project with root `admin`). Set every variable from `.env.example` on the host, and `TRUST_PROXY=true` only behind a proxy that overwrites `X-Forwarded-For` (Vercel does). The `Dockerfile` copies `certs/` for container hosts. Read [deployment](docs/DEPLOYMENT.md) and [security](docs/SECURITY.md) before launch.

## Checks

```sh
npm run typecheck
npm test
npm run build
# Against a running server and a disposable test database (never the live one):
node --env-file=.env.test --import tsx node_modules/@playwright/test/cli.js test
```

More detail: [database](docs/DATABASE.md), [API](docs/API.md), [tickets](docs/TICKETING.md), [testing](docs/TESTING.md), [architecture](docs/ARCHITECTURE.md).

## Event facts and outstanding configuration

22 December 2026; Campus 25, Lecture Halls, KIIT University, Bhubaneswar. KIIT undergraduate years 1–4; exactly three members. Hours, fees, prizes, deadlines, sponsors, and contact addresses are not invented. Timing is controlled by `EVENT_TIME_LABEL`. Organizer names are rendered as text rather than inaccurate logo substitutes. Official logo assets and approved contact details remain organizer inputs.

The preloader uses the user-supplied recording of the Dribbble animation, inspected locally and trimmed to the cockpit approach with a glass-mask zoom into the live landing page. Its optimized media is self-hosted in `public/media`. The landing-page emblem and ticket geometry are original; the ticket reference remains based on the supplied creative description.

The homepage includes the native interactive Holocron from `holocron-web.zip`. See [3D integration and validation](docs/HOLOCRON_3D_INTEGRATION.md) for architecture, fallback regeneration, accessibility, performance controls and remaining browser checks.
