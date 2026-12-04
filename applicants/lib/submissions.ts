import { randomUUID } from "node:crypto";
import { z } from "zod";
import { db, rows, sql } from "./db";
import { ApiError } from "./security";

export const teamCode = z
  .string({ error: "Enter your team code." })
  .trim()
  .toUpperCase()
  .regex(/^HL-[0-9A-F]{12}$/, "Team codes look like HL-1A2B3C4D5E6F.");
const httpUrl = z
  .string({ error: "Enter both links." })
  .trim()
  .max(300)
  .refine((v) => {
    try {
      return ["https:", "http:"].includes(new URL(v).protocol);
    } catch {
      return false;
    }
  }, "Enter a full http(s) address.");
export const submissionSchema = z.object({
  code: teamCode,
  repoUrl: httpUrl
    .transform((v) => v.replace(/(\.git)?\/*$/, ""))
    .refine(
      (v) => /^https:\/\/github\.com\/[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}$/.test(v),
      "Enter a GitHub repository, like https://github.com/team/project.",
    ),
  liveUrl: httpUrl,
});

// Field messages reach the form as-is (the shared handler would say only "Check the supplied fields").
export function parse<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
  const r = schema.safeParse(input);
  if (!r.success) throw new ApiError(422, "VALIDATION", r.error.issues[0].message);
  return r.data;
}

// Only confirmed teams submit, and a scored submission is locked.
export async function submissionTeam(code: string) {
  const team = (
    await rows<{
      id: string;
      team_name: string;
      status: string;
      waitlisted: boolean;
      submitted_at: string | null;
      evaluated_at: string | null;
    }>(
      sql`SELECT id,team_name,status,waitlisted,submitted_at,evaluated_at FROM teams JOIN team_standing USING (id) WHERE public_registration_id=${code}`,
    )
  )[0];
  if (!team) throw new ApiError(404, "NOT_FOUND", "No team has this code. Check your ticket or registration page.");
  if (team.status !== "registered")
    throw new ApiError(403, "REVOKED", "This team's registration was revoked.");
  if (team.waitlisted)
    throw new ApiError(403, "WAITLISTED", "Waitlisted teams cannot submit a project.");
  if (team.evaluated_at)
    throw new ApiError(409, "LOCKED", "This project has been evaluated; the submission is locked.");
  return team;
}

export async function submitProject(input: unknown) {
  const data = parse(submissionSchema, input);
  const team = await submissionTeam(data.code);
  const submittedAt = await db.transaction(async (tx) => {
    // evaluated_at IS NULL again here: scoring may land between the check above and this write.
    const saved = (
      await tx.execute(
        sql`UPDATE teams SET repo_url=${data.repoUrl},live_url=${data.liveUrl},submitted_at=now(),updated_at=now(),submission_no=COALESCE(submission_no,nextval('submission_no_seq')) WHERE id=${team.id} AND status='registered' AND evaluated_at IS NULL RETURNING submitted_at`,
      )
    ).rows[0] as { submitted_at: string } | undefined;
    if (!saved) throw new ApiError(409, "LOCKED", "This submission can no longer be changed.");
    await tx.execute(
      sql`INSERT INTO registration_audit_events(id,team_id,action,actor_type) VALUES(${randomUUID()},${team.id},${team.submitted_at ? "submission_updated" : "submitted"},'team')`,
    );
    await tx.execute(sql`SELECT balance_evaluations()`);
    return saved.submitted_at;
  });
  return { teamName: team.team_name, submittedAt, updated: Boolean(team.submitted_at) };
}
