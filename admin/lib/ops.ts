import { randomUUID } from "node:crypto";
import { db, rows, sql } from "./db";
import { hash, newPin, passwordHash } from "./crypto";
import type { Role } from "./roles";

// A refusal the UI may show verbatim; anything else is an unexpected failure.
export class Refused extends Error {}

/* ---------------------------------------------------------------- staff -- */

export const listStaff = () =>
  rows<{ id: string; username: string; roles: Role[]; created_at: string }>(
    sql`SELECT id,username,roles,created_at FROM admin_users WHERE active ORDER BY created_at`,
  );

export async function createStaff(username: string, roles: Role[]) {
  const pin = newPin();
  // Removed accounts keep their row (check-ins reference it), so their name stays taken too.
  const inserted = await rows(
    sql`INSERT INTO admin_users(id,username,password_hash,roles) VALUES(${randomUUID()},${username},${passwordHash(pin)},${sql.param(roles)}::text[]) ON CONFLICT(username) DO NOTHING RETURNING id`,
  );
  if (!inserted.length) throw new Refused(`The username "${username}" is already taken.`);
  return { username, pin };
}

// The superadmin row is excluded in SQL so no code path can modify it.
export async function setRoles(id: string, roles: Role[]) {
  const updated = await rows(
    sql`UPDATE admin_users SET roles=${sql.param(roles)}::text[] WHERE id=${id} AND active AND NOT 'superadmin'=ANY(roles) RETURNING id`,
  );
  if (!updated.length) throw new Refused("This account cannot be changed.");
}

export async function removeStaff(id: string) {
  // Deactivate rather than delete: check-ins and audit events reference the account.
  await db.transaction(async (tx) => {
    const removed = await tx.execute(
      sql`UPDATE admin_users SET active=false WHERE id=${id} AND active AND NOT 'superadmin'=ANY(roles) RETURNING id`,
    );
    if (!removed.rows.length)
      throw new Refused("This account cannot be removed.");
    await tx.execute(sql`DELETE FROM admin_sessions WHERE admin_id=${id}`);
  });
}

/* -------------------------------------------------------- registrations -- */

// Display only: the rule itself lives in the team_standing view (applicants/migrations/005), shared by both apps.
export const WAITLIST_CAP = 100;
const ranked = sql`(SELECT t.*, s.waitlisted FROM teams t JOIN team_standing s USING (id))`;

export const FILTERS = ["confirmed", "waitlisted", "checked_in", "revoked"] as const;

export const listRegistrations = (search: string, filter: string) =>
  rows<{
    public_registration_id: string;
    team_name: string;
    status: string;
    waitlisted: boolean;
    created_at: string;
    checked_in_at: string | null;
    members: { name: string; year: number }[];
  }>(
    sql`SELECT t.public_registration_id,t.team_name,t.status,t.waitlisted,t.created_at,t.checked_in_at,
      (SELECT json_agg(json_build_object('name',p.full_name,'year',p.academic_year) ORDER BY p.position) FROM participants p WHERE p.team_id=t.id) AS members
      FROM ${ranked} t
      WHERE (${search}='' OR t.team_name ILIKE ${"%" + search + "%"} OR t.public_registration_id ILIKE ${"%" + search + "%"})
      AND (${filter}=''
        OR (${filter}='confirmed' AND t.status='registered' AND NOT t.waitlisted)
        OR (${filter}='waitlisted' AND t.waitlisted)
        OR (${filter}='checked_in' AND t.checked_in_at IS NOT NULL)
        OR (${filter}='revoked' AND t.status='revoked'))
      ORDER BY t.created_at DESC LIMIT 200`,
  );

export async function teamDetail(publicId: string, actorId: string) {
  const team = (
    await rows<{ id: string; team_name: string; status: string }>(
      sql`SELECT id,team_name,status FROM teams WHERE public_registration_id=${publicId}`,
    )
  )[0];
  if (!team) return;
  await db.execute(
    sql`INSERT INTO registration_audit_events(id,team_id,action,actor_type,actor_id) VALUES(${randomUUID()},${team.id},'participant_records_viewed','organizer',${actorId})`,
  );
  const members = await rows<{
    full_name: string;
    roll_number: string;
    email: string;
    phone: string;
    academic_year: number;
    branch: string;
    is_team_leader: boolean;
  }>(
    sql`SELECT full_name,roll_number,email,phone,academic_year,branch,is_team_leader FROM participants WHERE team_id=${team.id} ORDER BY position`,
  );
  return { ...team, members };
}

export async function revoke(publicId: string, actorId: string) {
  await db.transaction(async (tx) => {
    const locked = (
      await tx.execute(
        sql`UPDATE teams SET status='revoked',updated_at=now() WHERE public_registration_id=${publicId} AND status<>'revoked' RETURNING id`,
      )
    ).rows[0] as { id: string } | undefined;
    if (!locked) throw new Refused("Team not found or already revoked.");
    await tx.execute(
      sql`UPDATE participants SET active=false WHERE team_id=${locked.id}`,
    );
    await tx.execute(
      sql`INSERT INTO registration_audit_events(id,team_id,action,actor_type,actor_id) VALUES(${randomUUID()},${locked.id},'revoke','organizer',${actorId})`,
    );
  });
}

/* ------------------------------------------------------------- check-in -- */

export async function inspectTicket(token: string) {
  const r = (
    await rows<{
      status: string;
      waitlisted: boolean;
      public_registration_id: string;
      team_name: string;
      checked_in_at: string | null;
    }>(
      sql`SELECT status,waitlisted,public_registration_id,team_name,checked_in_at FROM ${ranked} t WHERE ticket_hash=${hash(token)}`,
    )
  )[0];
  if (!r) return { status: "invalid" as const };
  return {
    status:
      r.status === "revoked"
        ? ("revoked" as const)
        : r.checked_in_at
          ? ("already_checked_in" as const)
          : r.waitlisted
            ? ("waitlisted" as const)
            : ("valid" as const),
    registrationId: r.public_registration_id,
    teamName: r.team_name,
    checkedInAt: r.checked_in_at,
  };
}

export async function checkIn(token: string, actorId: string) {
  const admitted = await db.transaction(async (tx) => {
    // One conditional UPDATE: concurrent scans cannot both admit the team.
    const row = (
      await tx.execute(
        sql`UPDATE teams SET checked_in_at=now(),checked_in_by=${actorId} WHERE ticket_hash=${hash(token)} AND status<>'revoked' AND checked_in_at IS NULL AND NOT EXISTS (SELECT 1 FROM ${ranked} r WHERE r.id=teams.id AND r.waitlisted) RETURNING id`,
      )
    ).rows[0] as { id: string } | undefined;
    if (row)
      await tx.execute(
        sql`INSERT INTO registration_audit_events(id,team_id,action,actor_type,actor_id) VALUES(${randomUUID()},${row.id},'checked_in','organizer',${actorId})`,
      );
    return row;
  });
  if (admitted) return;
  const { status } = await inspectTicket(token);
  throw new Refused(
    status === "already_checked_in"
      ? "This team is already checked in."
      : status === "revoked"
        ? "This ticket is revoked."
        : status === "waitlisted"
          ? `This team is on the waitlist (beyond the first ${WAITLIST_CAP} teams).`
          : "Invalid ticket.",
  );
}

/* ------------------------------------------------------------- overview -- */

// Event days are counted in IST; aggregate counts only, no participant details.
export async function overview() {
  const [days, years, standing] = await Promise.all([
    rows<{ day: string; teams: number; members: number; checkins: number; revoked: number }>(sql`
      WITH events AS (
        SELECT created_at AS at, 1 AS teams, 0 AS members, 0 AS checkins, 0 AS revoked FROM teams
        UNION ALL SELECT created_at, 0, 1, 0, 0 FROM participants
        UNION ALL SELECT checked_in_at, 0, 0, 1, 0 FROM teams WHERE checked_in_at IS NOT NULL
        UNION ALL SELECT updated_at, 0, 0, 0, 1 FROM teams WHERE status='revoked'
      )
      SELECT to_char(at AT TIME ZONE 'Asia/Kolkata','YYYY-MM-DD') AS day,
        sum(teams)::int AS teams, sum(members)::int AS members, sum(checkins)::int AS checkins, sum(revoked)::int AS revoked
      FROM events WHERE at > now() - interval '25 months' GROUP BY 1`),
    rows<{ academic_year: number; n: number }>(
      sql`SELECT academic_year, count(*)::int AS n FROM participants WHERE active GROUP BY 1 ORDER BY 1`,
    ),
    rows<{ confirmed: number; waitlisted: number }>(
      sql`SELECT count(*) FILTER (WHERE status='registered' AND NOT waitlisted)::int AS confirmed, count(*) FILTER (WHERE waitlisted)::int AS waitlisted FROM ${ranked} t`,
    ),
  ]);
  const today = (
    await rows<{ d: string }>(sql`SELECT to_char(now() AT TIME ZONE 'Asia/Kolkata','YYYY-MM-DD') AS d`)
  )[0].d;
  return {
    today,
    cap: WAITLIST_CAP,
    ...standing[0],
    daily: Object.fromEntries(days.map(({ day, ...counts }) => [day, counts])),
    years: years.map((y) => ({ label: ["First", "Second", "Third"][y.academic_year - 1] + " year", value: y.n })),
  };
}
