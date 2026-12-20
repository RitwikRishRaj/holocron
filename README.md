<div align="center">

<img src="applicants/public/brand/holocron-logo.png" width="96" height="96" alt="HOL0CRON logo" />

# HOL0CRON

**The registration site and staff control room behind the HOL0CRON hackathon.**<br />
**Two apps, one database, zero spreadsheets.**

HOL0CRON was a product-building hackathon for the competitive programming community,<br />
run by the AlgoZenith KIIT Chapter, KodeWreck and the OpenAI Student Collective at KIIT University on 12 December 2026.<br />
This repository is everything that ran it: sign-ups, tickets, check-in at the door, project submissions and judging.

**184 teams · 552 students registered · 62 teams checked in · 48 projects submitted**

[**Visit the site →**](https://holocron-az.vercel.app/)

<br />

![Next.js](https://img.shields.io/badge/Next.js_16-000000?style=flat-square&logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React_19-20232A?style=flat-square&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-3FCF8E?style=flat-square&logo=supabase&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-000000?style=flat-square&logo=threedotjs&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS_4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![Drizzle](https://img.shields.io/badge/Drizzle_ORM-C5F74F?style=flat-square&logo=drizzle&logoColor=black)

<br />

<img src="docs/media/site-home.png" width="820" alt="The HOL0CRON landing page: a bronze and blue 3D Holocron cube floating in front of the word HOLOCRON" />

</div>

<br />

## Contents

- [What's inside](#whats-inside)
- [The public site](#the-public-site)
- [The control room](#the-control-room)
- [The algorithms that make it work](#the-algorithms-that-make-it-work)
- [How it fits together](#how-it-fits-together)
- [Built with](#built-with)
- [Run it locally](#run-it-locally)
- [Credits](#credits)

## What's inside

| Folder | What it is | Who uses it |
| --- | --- | --- |
| [`applicants/`](applicants) | The public site: landing page, team registration, tickets, ticket verification and project submission. Owns the database migrations. | Participants |
| [`admin/`](admin) | The control room: live overview, registrations, QR check-in, blind evaluation, leaderboard, staff accounts and tickets. | Organizers, judges, help desk |

Both apps are separate Next.js deployments that talk to the **same PostgreSQL database**. There is no API between them: the database is the contract, and the rules that matter (who is waitlisted, who judges what, who may check in) live in SQL, so both apps always agree.

## The public site

A team of three signs up in four steps, gets a collectible ticket and later submits its project. The site opens with a cinematic cockpit preloader and an interactive 3D Holocron you can spin.

<table>
  <tr>
    <td width="50%"><img src="docs/media/site-register.png" alt="Team registration, step 1 of 4: team name, leader name and KIIT email" /></td>
    <td width="50%"><img src="docs/media/ticket.png" alt="A team ticket: the Holocron emblem, team name, HL- code, the three members and a QR code" /></td>
  </tr>
  <tr>
    <td align="center"><sub>Four-step registration</sub></td>
    <td align="center"><sub>The ticket, rendered on the server as PNG or PDF</sub></td>
  </tr>
</table>

- **Four-step registration** for exactly three KIIT students. The terms and privacy notice must be scrolled to the end before they can be accepted.
- **Team names are unique the way people read them:** case, repeated spaces and Unicode width tricks don't create a "different" name.
- **Tickets** are drawn on the server as PNG and PDF, with the team's own QR code.
- **Public verification:** scanning a ticket shows only the team's status, never its members' details.
- **Project submission** by team code, with a GitHub repo and a live link. Teams can replace their links until their project is scored.

## The control room

One app, four roles. Each person sees only the pages their roles allow, and every server action checks the role again.

| Role | Can do |
| --- | --- |
| **Superadmin** | Everything, plus admitting waitlisted teams, deleting teams, changing locked scores, switching check-in halves and issuing tickets |
| **Admin** | Staff accounts, registrations (view, export, revoke), evaluation and check-in |
| **Evaluator** | Overview, their own evaluation queue and the leaderboard, with team identities hidden |
| **Receptionist** | Overview and the QR check-in scanner |

<img src="docs/media/admin-overview.png" width="820" alt="The Overview dashboard: KPI cards for teams, members, check-ins, revocations, waitlist and submissions, a registrations chart and members by year" />

<sub><i>Demo data: the numbers on this dashboard are illustrative, not the real event figures.</i></sub>

<table>
  <tr>
    <td width="50%"><img src="docs/media/admin-registrations.png" alt="Registrations: a searchable, filterable table of teams with members colour-coded by year, status and check-in times" /></td>
    <td width="50%"><img src="docs/media/admin-check-in.png" alt="Check-in: a camera QR scanner with a First half / Second half switch" /></td>
  </tr>
  <tr>
    <td align="center"><sub>Registrations: search, filter and CSV export</sub></td>
    <td align="center"><sub>Check-in: phone camera scanner, two event halves</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/media/admin-evaluation.png" alt="Evaluation: a submission queue on the left and an 18-criterion score sheet on the right" /></td>
    <td width="50%"><img src="docs/media/admin-leaderboard.png" alt="Leaderboard: teams ranked by score out of 90 with six category subtotals and a compliance badge" /></td>
  </tr>
  <tr>
    <td align="center"><sub>Evaluation: an 18-criterion rubric, scored out of 90<br /><i>Demo data: these teams and scores are not real.</i></sub></td>
    <td align="center"><sub>Leaderboard: category subtotals and compliance<br /><i>Demo data: these teams and scores are not real.</i></sub></td>
  </tr>
</table>

<img src="docs/media/admin-tickets.png" width="820" alt="Tickets: a superadmin types a team's HL- code and a QR code appears on screen to download that team's ticket" />

<sub>Lost your ticket? The help desk types your team code, and you scan the screen to download it again.</sub>

> Every screenshot here comes from a local copy filled with made-up teams. No real participant data appears in this repository.

## The algorithms that make it work

A hackathon desk is a small distributed system: several phones scanning tickets at once, a dozen judges scoring in parallel, teams submitting until the last second. These are the pieces that kept it correct.

### 1. Fair judging queues with the fewest possible moves

Every new submission must land with a judge, every judge's queue should stay the same size, and work already on someone's screen shouldn't jump around. `balance_evaluations()` ([`007_submissions_evaluation.sql`](applicants/migrations/007_submissions_evaluation.sql)) does all three in one SQL function:

1. It hands back work held by anyone who is no longer an evaluator.
2. Each evaluator's target is `floor(pending ÷ evaluators)`. The leftover `pending mod evaluators` places go to the judges **who already hold the most**, so the fewest submissions have to move.
3. It trims queues above their target from the back (newest first), then fills short queues **round-robin, oldest submission first**, by joining numbered free submissions to numbered empty slots (`generate_series` + `row_number()`).

The result: every unscored queue is always **within one** of every other. It runs inside the same transaction as each submission, under a `pg_advisory_xact_lock`, so two teams submitting at the same moment can't produce two different deals.

```mermaid
flowchart LR
    S["Team submits"] --> T["Same transaction"]
    T --> R["1. Release work held by<br/>non-evaluators"]
    R --> G["2. Target per judge =<br/>floor(n/k), +1 for the<br/>judges holding the most"]
    G --> M["3. Trim overfull queues<br/>(newest first)"]
    M --> F["4. Deal free work round-robin<br/>(oldest first)"]
    F --> I(["Every queue within 1<br/>of every other"])
```

### 2. A waitlist with no counter to drift

There is no `confirmed_count` column to fall out of sync. Waitlist status is **computed** by a view, [`team_standing`](applicants/migrations/006_superadmins_admit_delete.sql):

```sql
(status = 'registered' AND NOT admitted
  AND row_number() OVER (PARTITION BY status ORDER BY created_at, id) > 100) AS waitlisted
```

The first 100 active teams in sign-up order are confirmed. If one is revoked, the next team **moves up automatically**, because its row number just changed. A superadmin can also admit a team by hand, on top of the 100. Ties on the same timestamp are broken by `id`, so the order never changes between reads.

### 3. Check-in that two desks can't double-count

Two receptionists can scan the same ticket at the same second. Check-in is **one conditional `UPDATE`** that re-reads the current half (`event_state`) inside the statement:

- **First half:** succeeds only if `checked_in_at IS NULL`.
- **Second half:** succeeds only if the team checked in during the first half and not yet in the second.

The database settles the race. Exactly one desk gets "checked in"; the other is told "This team is already checked in."

```mermaid
sequenceDiagram
    participant A as Desk A
    participant B as Desk B
    participant DB as PostgreSQL
    A->>DB: UPDATE … WHERE checked_in_at IS NULL (half 1)
    B->>DB: UPDATE … WHERE checked_in_at IS NULL (half 1)
    DB-->>A: 1 row: checked in ✓
    DB-->>B: 0 rows: already checked in
```

### 4. Tickets that can't be forged, and a database that can't leak them

- **The QR code holds an HMAC.** It carries `HMAC-SHA256(secret, "ticket:" + team id)`. Without the server secret, nobody can make a valid ticket for another team.
- **The database stores only the SHA-256 hash of that token.** A leaked database dump contains no working tickets. A scan hashes the token and looks the hash up.
- **Help-desk download links are signed too.** They carry their own HMAC over `code:expiry`, are valid for 10 minutes, and are compared with `timingSafeEqual` so response timing gives nothing away.

### 5. Blind judging, enforced by the database

Evaluators who aren't admins **never receive** team names or codes. The query itself returns `CASE WHEN reveal THEN team_name END`, so the names aren't merely hidden in the browser; they never leave PostgreSQL. Judges see "Submission #17".

Once saved, a score is **locked**:
- The row is read with `SELECT … FOR UPDATE`, so two judges saving the same project can't both win.
- Only a superadmin can change a saved score. The original judge stays credited, and every change is written to the audit log as `evaluation_modified`.

### 6. Small things done properly

- **Staff sign-in:**
  - 6-digit PINs come from `crypto.randomInt` and are stored with **scrypt** and a per-user salt.
  - Session tokens are stored only as hashes.
  - Sign-in attempts are rate-limited by a **fixed-window limiter written as a single upsert**, so there's no read-then-write race.
- **Fair ranking:** the leaderboard uses **standard competition ranking**, so equal totals share a place (1, 1, 3).
- **Overview chart:** it picks the smallest time range that still covers the first registration, so the chart fills its frame on day 1 and on day 60.
- **No public database access:** row-level security is switched on with **no policies**, so Supabase's public API key can't read participant data at all.
- **Real-database tests:** tests run against **PGlite**, a real PostgreSQL compiled to WebAssembly. Every SQL rule above is tested against actual Postgres, not mocks.

## How it fits together

```mermaid
flowchart LR
    subgraph Public["applicants/ (public site)"]
        H["Landing page<br/>3D Holocron"]
        RG["Registration"]
        TK["Ticket PNG / PDF"]
        V["/verify/&lt;token&gt;"]
        SB["/submit"]
    end
    subgraph Staff["admin/ (control room)"]
        OV["Overview"]
        RE["Registrations + CSV"]
        CI["QR check-in"]
        EV["Evaluation"]
        LB["Leaderboard"]
        TI["Tickets + /t/&lt;code&gt;"]
    end
    DB[("PostgreSQL (Supabase)<br/>team_standing view<br/>balance_evaluations()<br/>event_state")]

    RG --> DB
    SB --> DB
    V --> DB
    TK --> DB
    DB <--> OV & RE & CI & EV & LB & TI
    TI -. "signed 10-minute link" .-> TK
    CI -. "scans the ticket QR" .-> V
```

A team's journey through the system:

```mermaid
stateDiagram-v2
    [*] --> Confirmed: registers (first 100)
    [*] --> Waitlisted: registers (after 100)
    Waitlisted --> Confirmed: moves up or admitted
    Confirmed --> CheckedIn: QR scanned, first half
    Waitlisted --> CheckedIn: QR scanned, first half
    CheckedIn --> SecondHalf: QR scanned, second half
    SecondHalf --> Submitted: repo + live link
    Submitted --> Scored: a judge from the balanced queue
    Scored --> [*]: leaderboard
    Confirmed --> Revoked
    Waitlisted --> Revoked
```

## Built with

| Layer | Technology |
| --- | --- |
| Front end | [Next.js 16](https://nextjs.org) App Router and server actions, React 19, TypeScript, [Tailwind CSS 4](https://tailwindcss.com) |
| 3D and motion | [Three.js](https://threejs.org) for the interactive Holocron |
| Database | PostgreSQL on [Supabase](https://supabase.com), [Drizzle ORM](https://orm.drizzle.team) with raw SQL where it matters, plain SQL migrations |
| Tickets | [sharp](https://sharp.pixelplumbing.com) (PNG), [pdf-lib](https://pdf-lib.js.org) (PDF), [qrcode](https://github.com/soldair/node-qrcode), [jsQR](https://github.com/cozmo/jsQR) for the camera scanner |
| Validation | [Zod](https://zod.dev) |
| Testing | [Vitest](https://vitest.dev), [PGlite](https://pglite.dev) (Postgres in WebAssembly), [Playwright](https://playwright.dev) |

## Run it locally

You need Node 22+ and PostgreSQL 16+. The repo can also start a local PostgreSQL for you.

```sh
# 1. The public site, which owns the migrations
cd applicants
npm ci
cp .env.example .env.local          # set DATABASE_URL, APP_ORIGIN and TOKEN_SECRET (openssl rand -hex 32)
npm run db:local                     # optional, in its own terminal: local PostgreSQL on port 54330
npm run db:migrate
npm run dev                          # http://localhost:3000

# 2. The control room
cd ../admin
npm ci
cp .env.example .env.local           # same DATABASE_URL and TOKEN_SECRET as applicants
node --env-file=.env.local --import tsx scripts/superadmin.ts <your-name>   # prints your 6-digit PIN
npm run dev                          # http://localhost:3001
```

Each app has its own README with deployment, security and configuration details: [`applicants/README.md`](applicants/README.md) and [`admin/README.md`](admin/README.md).

## Credits

<table>
  <tr>
    <td align="center" width="50%">
      <a href="https://github.com/kauntiaakash2"><img src="https://github.com/kauntiaakash2.png" width="96" height="96" alt="Akash Aggrawal" /></a><br />
      <b>Akash Aggrawal</b><br />
      <a href="https://github.com/kauntiaakash2">@kauntiaakash2</a><br />
      <sub>Prime developer of the public site (<code>applicants/</code>): the landing page, 3D Holocron, registration, tickets and verification</sub>
    </td>
    <td align="center" width="50%">
      <a href="https://github.com/RitwikRishRaj"><img src="https://github.com/RitwikRishRaj.png" width="96" height="96" alt="Ritwik" /></a><br />
      <b>Ritwik</b><br />
      <a href="https://github.com/RitwikRishRaj">@RitwikRishRaj</a><br />
      <sub>The control room (<code>admin/</code>): check-in, evaluation, judging queues, tickets desk and operations</sub>
    </td>
  </tr>
</table>

- Organised by the **AlgoZenith KIIT Chapter × KodeWreck × OpenAI Student Collective**, School of Computer Engineering, KIIT University.
- Thanks to every judge, volunteer and the 552 students who registered.

<br />

<div align="center">

<sub>Built for HOL0CRON 2026. Build what comes next.</sub>

</div>
