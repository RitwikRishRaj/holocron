import { randomUUID } from "node:crypto";
import { db, sql } from "@/lib/db";
import { currentStaff } from "@/lib/session";
import { can } from "@/lib/roles";
import { listRegistrations } from "@/lib/ops";

// Prefix cells that a spreadsheet would execute as formulas.
const csvCell = (value: unknown) => {
  const text = String(value ?? "");
  const safe =
    /^[\s]*[=+@-]/.test(text) || /^[\t\r\n]/.test(text) ? "'" + text : text;
  return '"' + safe.replace(/"/g, '""') + '"';
};

export async function GET(req: Request) {
  const me = await currentStaff();
  if (!me || !can(me.roles, "/registrations"))
    return new Response("Not allowed.", { status: 403 });
  const url = new URL(req.url);
  const found = await listRegistrations(
    (url.searchParams.get("search") || "").slice(0, 100),
    url.searchParams.get("status") || "",
    null,
  );
  await db.execute(
    sql`INSERT INTO registration_audit_events(id,action,actor_type,actor_id) VALUES(${randomUUID()},'registration_export','organizer',${me.id})`,
  );
  const csv = [
    "Registration ID,Team,Status,Registered,Checked in,Checked in (second half),Member 1,Member 1 email,Member 2,Member 2 email,Member 3,Member 3 email",
    // Explicit columns: names and emails only, no roll numbers or phones. Every export is audited.
    ...found.map((r) =>
      [
        r.public_registration_id,
        r.team_name,
        r.status === "revoked" ? "revoked" : r.waitlisted ? "waitlisted" : "confirmed",
        // ISO 8601 (UTC) so spreadsheets sort it as a date.
        new Date(r.created_at).toISOString(),
        r.checked_in_at && new Date(r.checked_in_at).toISOString(),
        r.second_checked_in_at && new Date(r.second_checked_in_at).toISOString(),
        ...[0, 1, 2].flatMap((i) => [r.members?.[i]?.name, r.members?.[i]?.email]),
      ]
        .map(csvCell)
        .join(","),
    ),
  ].join("\r\n");
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="hol0cron-registrations.csv"',
      "Cache-Control": "no-store",
    },
  });
}
