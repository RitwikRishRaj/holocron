import Link from "next/link";
import { Download, Search, X } from "lucide-react";
import { currentStaff } from "@/lib/session";
import { can } from "@/lib/roles";
import { FILTERS, WAITLIST_CAP, listRegistrations, teamDetail } from "@/lib/ops";
import { Badge, PageHeader, Panel, td, th, when } from "@/components/ui/page";
import { fieldClass } from "@/components/ui/app-dashboard-shell-utils/app-block-kit";
import { TeamActions } from "./TeamActions";

const FILTER_LABEL: Record<(typeof FILTERS)[number], string> = {
  confirmed: "Confirmed",
  waitlisted: "Waitlisted",
  checked_in: "Checked in (first half)",
  checked_in_2: "Checked in (second half)",
  revoked: "Revoked",
};
// Academic year colour coding: 1st blue, 2nd green, 3rd yellow, 4th orange (shared by the legend and the members column).
const YEAR = [
  { label: "1st year", color: "var(--blk-info)" },
  { label: "2nd year", color: "var(--blk-success)" },
  { label: "3rd year", color: "var(--blk-warning)" },
  { label: "4th year", color: "var(--bjork-accent)" },
];

export default async function Registrations({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const me = await currentStaff();
  if (!me || !can(me.roles, "/registrations")) return null;
  const superadmin = me.roles.includes("superadmin");
  const params = await searchParams;
  const one = (k: string) => String(params[k] ?? "").slice(0, 100);
  const search = one("search"),
    status = (FILTERS as readonly string[]).includes(one("status")) ? one("status") : "",
    team = /^HL-[0-9A-F]{12}$/.test(one("team"))
      ? await teamDetail(one("team"), me.id)
      : undefined;
  const list = await listRegistrations(search, status);
  const query = new URLSearchParams({ search, status }).toString();
  return (
    <>
      <PageHeader
        title="Registrations"
        description={
          <>
            Every team that has registered. Open a team to see its members or revoke it{superadmin ? ", admit it from the waitlist or delete it" : ""}. The first{" "}
            {WAITLIST_CAP} teams are confirmed; later teams are waitlisted, and a superadmin can admit any of them by hand.
            <span className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
              {YEAR.map((y) => (
                <span key={y.label} className="inline-flex items-center gap-1.5">
                  <span aria-hidden="true" className="size-2 rounded-full" style={{ background: y.color }} />
                  <span style={{ color: y.color }}>{y.label}</span>
                </span>
              ))}
            </span>
          </>
        }
      >
        <a
          href={`/registrations/export?${query}`}
          download
          className="inline-flex h-8 items-center gap-1.5 rounded-[9px] border border-[color:var(--bjork-border)] bg-[var(--bjork-surface)] px-3 text-[13px] font-medium shadow-[var(--bjork-shadow-soft)] transition-colors hover:bg-[var(--bjork-surface-hover)] focus-visible:outline-2 focus-visible:outline-[color:var(--bjork-accent)]"
        >
          <Download aria-hidden="true" className="size-[15px]" />
          Export CSV
        </a>
      </PageHeader>

      {team && (
        <Panel aria-labelledby="team-heading" className="p-5 @3xl/main:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id="team-heading" className="text-[17px] font-semibold tracking-[-0.01em]">
                {team.team_name}
              </h2>
              <p className="mt-1 flex items-center gap-2 font-mono text-[12px] text-[color:var(--bjork-text-muted)]">
                {one("team")}
                <Badge tone={team.status === "revoked" ? "error" : team.waitlisted ? "warning" : "success"}>
                  {team.status === "revoked" ? "Revoked" : team.waitlisted ? "Waitlisted" : "Confirmed"}
                </Badge>
              </p>
            </div>
            <Link
              href={`/registrations?${query}`}
              aria-label="Close team details"
              className="grid size-8 place-items-center rounded-[9px] text-[color:var(--bjork-text-muted)] hover:bg-[var(--bjork-surface-hover)]"
            >
              <X aria-hidden="true" className="size-4" />
            </Link>
          </div>
          <ul className="mt-5 divide-y divide-[color:var(--bjork-border)] border-y border-[color:var(--bjork-border)]">
            {team.members.map((m) => (
              <li key={m.roll_number} className="grid gap-1 py-3 @3xl/main:grid-cols-[1.2fr_1fr_1.4fr_auto] @3xl/main:items-center @3xl/main:gap-4">
                <span className="font-medium">
                  {m.full_name}
                  {m.is_team_leader && (
                    <span className="ml-2 align-middle">
                      <Badge tone="info">Leader</Badge>
                    </span>
                  )}
                </span>
                <span className="font-mono text-[12.5px] text-[color:var(--bjork-text-medium)]">{m.roll_number}</span>
                <span className="truncate text-[13px] text-[color:var(--bjork-text-medium)]">
                  {m.email} · {m.phone}
                </span>
                <span className="text-[12.5px] text-[color:var(--bjork-text-muted)]">
                  Year {m.academic_year} · {m.branch}
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-4">
            <TeamActions
              id={one("team")}
              actions={[
                ...(superadmin && team.waitlisted ? (["admit"] as const) : []),
                ...(team.status !== "revoked" ? (["revoke"] as const) : []),
                ...(superadmin ? (["delete"] as const) : []),
              ]}
            />
          </div>
        </Panel>
      )}

      <Panel>
        <form className="flex flex-wrap items-center gap-2 border-b border-[color:var(--bjork-border)] p-3">
          <label className="relative min-w-[200px] flex-1">
            <span className="sr-only">Search by team name or ID</span>
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 size-[15px] -translate-y-1/2 text-[color:var(--bjork-text-soft)]"
            />
            <input
              name="search"
              type="search"
              defaultValue={search}
              maxLength={100}
              placeholder="Team name or HL- ID"
              className={`${fieldClass} pl-9`}
            />
          </label>
          <label>
            <span className="sr-only">Status</span>
            <select name="status" defaultValue={status} className={`${fieldClass} w-auto pr-8`}>
              <option value="">All teams</option>
              {FILTERS.map((f) => (
                <option key={f} value={f}>
                  {FILTER_LABEL[f]}
                </option>
              ))}
            </select>
          </label>
          <button className="h-10 cursor-pointer rounded-[9px] bg-[var(--bjork-text)] px-4 text-[14px] font-medium text-[color:var(--bjork-inverted-text)] transition-transform active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--bjork-accent)]">
            Filter
          </button>
        </form>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[13.5px]">
            <caption className="sr-only">Registrations, newest first</caption>
            <thead className="bg-[var(--bjork-panel)]">
              <tr className="border-b border-[color:var(--bjork-border)]">
                <th scope="col" className={th}>Team</th>
                <th scope="col" className={`${th} hidden @2xl/main:table-cell`}>ID</th>
                <th scope="col" className={th}>Members</th>
                <th scope="col" className={th}>Status</th>
                <th scope="col" className={`${th} hidden @3xl/main:table-cell`}>Registered</th>
                <th scope="col" className={`${th} hidden @3xl/main:table-cell`}>Checked in</th>
                <th scope="col" className={`${th} hidden @3xl/main:table-cell`}>Second half</th>
              </tr>
            </thead>
            <tbody>
              {list.map((r) => (
                <tr
                  key={r.public_registration_id}
                  className="border-b border-[color:var(--bjork-border)] transition-colors last:border-b-0 hover:bg-[var(--bjork-surface-hover)]"
                >
                  <td className={td}>
                    <Link
                      href={`/registrations?${query}&team=${r.public_registration_id}`}
                      className="font-medium underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-[color:var(--bjork-accent)]"
                    >
                      {r.team_name}
                    </Link>
                    <span className="block font-mono text-[11.5px] text-[color:var(--bjork-text-muted)] @2xl/main:hidden">
                      {r.public_registration_id}
                    </span>
                  </td>
                  <td className={`${td} hidden font-mono text-[12.5px] text-[color:var(--bjork-text-muted)] @2xl/main:table-cell`}>
                    {r.public_registration_id}
                  </td>
                  <td className={`${td} min-w-[220px]`}>
                    <span className="text-[13px]">
                      {(r.members ?? []).map((m, i) => (
                        <span key={i}>
                          {i > 0 && <span className="text-[color:var(--bjork-text-faint)]"> · </span>}
                          <span style={{ color: YEAR[m.year - 1]?.color }}>{m.name}</span>
                          <span className="sr-only"> ({YEAR[m.year - 1]?.label})</span>
                        </span>
                      ))}
                    </span>
                  </td>
                  <td className={td}>
                    <Badge
                      tone={
                        r.status === "revoked" ? "error" : r.checked_in_at ? "info" : r.waitlisted ? "warning" : "success"
                      }
                    >
                      {r.status === "revoked"
                        ? "Revoked"
                        : r.checked_in_at
                          ? "Checked in"
                          : r.waitlisted
                            ? "Waitlisted"
                            : "Confirmed"}
                    </Badge>
                  </td>
                  <td className={`${td} hidden whitespace-nowrap tabular-nums text-[color:var(--bjork-text-medium)] @3xl/main:table-cell`}>
                    {when(r.created_at)}
                  </td>
                  <td className={`${td} hidden whitespace-nowrap tabular-nums text-[color:var(--bjork-text-medium)] @3xl/main:table-cell`}>
                    {r.checked_in_at ? when(r.checked_in_at) : "—"}
                  </td>
                  <td className={`${td} hidden whitespace-nowrap tabular-nums text-[color:var(--bjork-text-medium)] @3xl/main:table-cell`}>
                    {r.second_checked_in_at ? when(r.second_checked_in_at) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!list.length && (
            <p className="px-4 py-12 text-center text-[13px] text-[color:var(--bjork-text-muted)]">
              No registrations match these filters.
            </p>
          )}
        </div>
        <p className="border-t border-[color:var(--bjork-border)] px-4 py-2.5 text-[12px] tabular-nums text-[color:var(--bjork-text-muted)]">
          {list.length} shown{list.length === 200 && " (first 200; narrow the search)"}
        </p>
      </Panel>
    </>
  );
}
