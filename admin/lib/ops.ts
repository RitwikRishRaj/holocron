import { randomUUID } from "node:crypto";
import { db, rows, sql } from "./db";
import { hash, newPin, passwordHash } from "./crypto";
import type { TicketTeam } from "./tickets";
import type { Role, Staff } from "./roles";
import type { Compliance } from "./rubric";

// A refusal the UI may show verbatim; anything else is an unexpected failure.
export class Refused extends Error {}

/* ---------------------------------------------------------------- staff -- */

export const listStaff = () =>
  rows<{ id: string; username: string; roles: Role[]; created_at: string }>(
    sql`SELECT id,username,roles,created_at FROM admin_users WHERE active ORDER BY created_at`,
  );

export async function createStaff(username: string, roles: Role[]) {
  const pin = newPin();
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

// Deletes the row; sessions cascade and check-ins keep their time (migration 006).
export async function removeStaff(id: string) {
  const removed = await rows(
    sql`DELETE FROM admin_users WHERE id=${id} AND NOT 'superadmin'=ANY(roles) RETURNING id`,
  );
  if (!removed.length) throw new Refused("This account cannot be removed.");
}

/* -------------------------------------------------------- registrations -- */

// Display only: the rule itself lives in the team_standing view (applicants/migrations/006), shared by both apps.
export const WAITLIST_CAP = 100;
const ranked = sql`(SELECT t.*, s.waitlisted FROM teams t JOIN team_standing s USING (id))`;

export const FILTERS = ["confirmed", "waitlisted", "checked_in", "checked_in_2", "revoked"] as const;

// The page shows the newest 200; the CSV export passes null (LIMIT NULL is no limit) so it never drops teams.
export const listRegistrations = (search: string, filter: string, limit: number | null = 200) =>
  rows<{
    public_registration_id: string;
    team_name: string;
    status: string;
    waitlisted: boolean;
    created_at: string;
    checked_in_at: string | null;
    second_checked_in_at: string | null;
    members: { name: string; year: number; email: string }[];
  }>(
    sql`SELECT t.public_registration_id,t.team_name,t.status,t.waitlisted,t.created_at,t.checked_in_at,t.second_checked_in_at,
      (SELECT json_agg(json_build_object('name',p.full_name,'year',p.academic_year,'email',p.email) ORDER BY p.position) FROM participants p WHERE p.team_id=t.id) AS members
      FROM ${ranked} t
      WHERE (${search}='' OR t.team_name ILIKE ${"%" + search + "%"} OR t.public_registration_id ILIKE ${"%" + search + "%"})
      AND (${filter}=''
        OR (${filter}='confirmed' AND t.status='registered' AND NOT t.waitlisted)
        OR (${filter}='waitlisted' AND t.waitlisted)
        OR (${filter}='checked_in' AND t.checked_in_at IS NOT NULL)
        OR (${filter}='checked_in_2' AND t.second_checked_in_at IS NOT NULL)
        OR (${filter}='revoked' AND t.status='revoked'))
      ORDER BY t.created_at DESC LIMIT ${limit}`,
  );

// The Tickets page passes actorId (each issued link is audited); the public download route does not.
export async function ticketTeam(publicId: string, actorId?: string): Promise<TicketTeam | undefined> {
  const team = (
    await rows<Omit<TicketTeam, "members">>(
      sql`SELECT id,public_registration_id,team_name,status,waitlisted,checked_in_at FROM ${ranked} t WHERE public_registration_id=${publicId}`,
    )
  )[0];
  if (!team) return;
  if (actorId)
    await db.execute(
      sql`INSERT INTO registration_audit_events(id,team_id,action,actor_type,actor_id) VALUES(${randomUUID()},${team.id},'ticket_link_issued','organizer',${actorId})`,
    );
  const members = await rows<TicketTeam["members"][number]>(
    sql`SELECT full_name,is_team_leader FROM participants WHERE team_id=${team.id} ORDER BY position`,
  );
  return { ...team, members };
}

export async function teamDetail(publicId: string, actorId: string) {
  const team = (
    await rows<{ id: string; team_name: string; status: string; waitlisted: boolean }>(
      sql`SELECT id,team_name,status,waitlisted FROM ${ranked} t WHERE public_registration_id=${publicId}`,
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

// Superadmin only (checked in the action). Admitted teams are confirmed on top of the cap, with no upper limit.
export async function admit(publicId: string, actorId: string) {
  const row = (
    await rows<{ id: string }>(
      sql`UPDATE teams SET admitted=true,updated_at=now() WHERE public_registration_id=${publicId} AND id IN (SELECT id FROM team_standing WHERE waitlisted) RETURNING id`,
    )
  )[0];
  if (!row) throw new Refused("This team is not on the waitlist.");
  await db.execute(
    sql`INSERT INTO registration_audit_events(id,team_id,action,actor_type,actor_id) VALUES(${randomUUID()},${row.id},'admitted_from_waitlist','organizer',${actorId})`,
  );
}

// Superadmin only. Members cascade; the audit trail keeps the event with team_id NULL.
export async function deleteTeam(publicId: string, actorId: string) {
  const row = (
    await rows<{ id: string }>(sql`DELETE FROM teams WHERE public_registration_id=${publicId} RETURNING id`)
  )[0];
  if (!row) throw new Refused("Team not found.");
  await db.execute(
    sql`INSERT INTO registration_audit_events(id,team_id,action,actor_type,actor_id) VALUES(${randomUUID()},NULL,'team_deleted','organizer',${actorId})`,
  );
}

/* ------------------------------------------------------------- check-in -- */

// Which half the door is checking (event_state, migration 010). A superadmin flips it on the Check-in page.
export const checkInHalf = async () =>
  (await rows<{ half: 1 | 2 }>(sql`SELECT check_in_half AS half FROM event_state`))[0].half;
export async function setCheckInHalf(half: 1 | 2) {
  await db.execute(sql`UPDATE event_state SET check_in_half=${half}`);
}

export async function inspectTicket(token: string) {
  const [r, half] = await Promise.all([
    rows<{
      status: string;
      waitlisted: boolean;
      public_registration_id: string;
      team_name: string;
      checked_in_at: string | null;
      second_checked_in_at: string | null;
    }>(
      sql`SELECT status,waitlisted,public_registration_id,team_name,checked_in_at,second_checked_in_at FROM ${ranked} t WHERE ticket_hash=${hash(token)}`,
    ).then((x) => x[0]),
    checkInHalf(),
  ]);
  if (!r) return { status: "invalid" as const, half };
  return {
    status:
      r.status === "revoked"
        ? ("revoked" as const)
        : half === 2
          ? !r.checked_in_at
            ? ("missed_first_half" as const)
            : r.second_checked_in_at
              ? ("already_checked_in" as const)
              : ("valid" as const)
          : r.checked_in_at
            ? ("already_checked_in" as const)
            : r.waitlisted
              ? ("waitlisted" as const)
              : ("valid" as const),
    half,
    registrationId: r.public_registration_id,
    teamName: r.team_name,
    checkedInAt: half === 2 ? r.second_checked_in_at : r.checked_in_at,
  };
}

export async function checkIn(token: string, actorId: string) {
  const admitted = await db.transaction(async (tx) => {
    // One conditional UPDATE per half, each re-checking the half: concurrent scans or a flip mid-scan cannot admit wrongly.
    const row = (
      await tx.execute(
        sql`UPDATE teams SET
          checked_in_at=CASE WHEN h.half=1 THEN now() ELSE checked_in_at END,
          checked_in_by=CASE WHEN h.half=1 THEN ${actorId}::uuid ELSE checked_in_by END,
          second_checked_in_at=CASE WHEN h.half=2 THEN now() ELSE second_checked_in_at END,
          second_checked_in_by=CASE WHEN h.half=2 THEN ${actorId}::uuid ELSE second_checked_in_by END
          FROM (SELECT check_in_half AS half FROM event_state) h
          WHERE ticket_hash=${hash(token)} AND status<>'revoked'
            AND ((h.half=1 AND checked_in_at IS NULL) OR (h.half=2 AND checked_in_at IS NOT NULL AND second_checked_in_at IS NULL))
          RETURNING teams.id, h.half`,
      )
    ).rows[0] as { id: string; half: number } | undefined;
    if (row)
      await tx.execute(
        sql`INSERT INTO registration_audit_events(id,team_id,action,actor_type,actor_id) VALUES(${randomUUID()},${row.id},${row.half === 2 ? "checked_in_second_half" : "checked_in"},'organizer',${actorId})`,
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
        : status === "missed_first_half"
          ? "This team did not check in during the first half, so it cannot check in now."
          : "Invalid ticket.",
  );
}

/* ----------------------------------------------------------- evaluation -- */

// Rebalances every evaluator's queue (applicants/migrations/007). Idempotent; serialised in SQL.
export const balance = () => db.execute(sql`SELECT balance_evaluations()`);

export type Submission = {
  submission_no: number;
  /** null unless revealed: evaluators who are not admins see only the number. */
  public_registration_id: string | null;
  team_name: string | null;
  repo_url: string;
  live_url: string;
  submitted_at: string;
  evaluator_id: string | null;
  evaluator: string | null;
  scores: number[] | null;
  compliance: Compliance;
  eval_notes: string | null;
  evaluated_at: string | null;
};

// Every live submission, oldest first: that is also each evaluator's queue order.
// Names are withheld in SQL, so they never reach a non-admin's page or browser.
export const listSubmissions = (reveal: boolean) =>
  rows<Submission>(
    sql`SELECT t.submission_no,CASE WHEN ${reveal} THEN t.public_registration_id END AS public_registration_id,CASE WHEN ${reveal} THEN t.team_name END AS team_name,t.repo_url,t.live_url,t.submitted_at,t.evaluator_id,u.username AS evaluator,t.scores,t.compliance,t.eval_notes,t.evaluated_at
      FROM teams t LEFT JOIN admin_users u ON u.id=t.evaluator_id
      WHERE t.status='registered' AND t.submitted_at IS NOT NULL ORDER BY t.submitted_at,t.id`,
  );

export const listEvaluators = () =>
  rows<{ id: string; username: string }>(
    sql`SELECT id,username FROM admin_users WHERE active AND 'evaluator'=ANY(roles) ORDER BY username`,
  );

// A score is locked once saved. Evaluators may score anything still unscored (so work moved off their
// queue mid-sheet is not lost); afterwards only a superadmin can change it, and the original evaluator stays credited.
export async function saveEvaluation(
  submissionNo: number,
  actor: Staff,
  data: { scores: number[]; compliance: Compliance; notes: string },
) {
  await db.transaction(async (tx) => {
    const team = (
      await tx.execute(
        sql`SELECT t.id,t.evaluated_at,t.evaluator_id,u.username AS scorer FROM teams t LEFT JOIN admin_users u ON u.id=t.evaluator_id
          WHERE t.submission_no=${submissionNo} AND t.status='registered' FOR UPDATE OF t`,
      )
    ).rows[0] as { id: string; evaluated_at: string | null; evaluator_id: string | null; scorer: string | null } | undefined;
    if (!team) throw new Refused("Submission not found.");
    const review = Boolean(team.evaluated_at);
    // Rebalancing can hand a project to someone else mid-sheet; say so, and the sheet keeps what was entered.
    if (review && !actor.roles.includes("superadmin"))
      throw new Refused(
        team.evaluator_id === actor.id
          ? "You already scored this project. It is locked; only a superadmin can change it."
          : `${team.scorer ?? "Another evaluator"} scored this project first, so yours was not saved (your entries are still on screen). Only a superadmin can change it.`,
      );
    if (!review && !actor.roles.includes("evaluator")) throw new Refused("Only evaluators can score projects.");
    await tx.execute(
      sql`UPDATE teams SET scores=${sql.param(data.scores)}::smallint[],compliance=${data.compliance},eval_notes=${data.notes || null},
        evaluator_id=CASE WHEN evaluated_at IS NULL THEN ${actor.id}::uuid ELSE evaluator_id END,evaluated_at=COALESCE(evaluated_at,now())
        WHERE id=${team.id}`,
    );
    await tx.execute(
      sql`INSERT INTO registration_audit_events(id,team_id,action,actor_type,actor_id) VALUES(${randomUUID()},${team.id},${review ? "evaluation_modified" : "evaluated"},'organizer',${actor.id})`,
    );
  });
}

// Admins and superadmins evaluate only when they opt in: it adds or removes their own evaluator role.
export async function setEvaluating(id: string, on: boolean) {
  await db.execute(
    sql`UPDATE admin_users SET roles=array_remove(roles,'evaluator') || CASE WHEN ${on} THEN ARRAY['evaluator'] ELSE ARRAY[]::text[] END
      WHERE id=${id} AND active AND roles && ARRAY['admin','superadmin']`,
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
    rows<{ confirmed: number; waitlisted: number; submitted: number; scored: number }>(
      sql`SELECT count(*) FILTER (WHERE status='registered' AND NOT waitlisted)::int AS confirmed, count(*) FILTER (WHERE waitlisted)::int AS waitlisted,
        count(*) FILTER (WHERE status='registered' AND submitted_at IS NOT NULL)::int AS submitted, count(*) FILTER (WHERE status='registered' AND evaluated_at IS NOT NULL)::int AS scored FROM ${ranked} t`,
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
    years: years.map((y) => ({ label: ["First", "Second", "Third", "Fourth"][y.academic_year - 1] + " year", value: y.n })),
  };
}
