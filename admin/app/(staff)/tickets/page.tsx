import { headers } from "next/headers";
import { Download, Search } from "lucide-react";
import { currentStaff } from "@/lib/session";
import { can } from "@/lib/roles";
import { ticketTeam } from "@/lib/ops";
import { LINK_MINUTES, configured, ticketLink } from "@/lib/tickets";
import { Badge, Empty, PageHeader, Panel, when } from "@/components/ui/page";
import { fieldClass } from "@/components/ui/app-dashboard-shell-utils/app-block-kit";

const button =
  "inline-flex h-10 cursor-pointer items-center gap-2 rounded-[9px] px-4 text-[14px] font-medium transition-transform active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--bjork-accent)]";

export default async function TicketsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const me = await currentStaff();
  if (!me || !can(me.roles, "/tickets")) return null;
  const code = String((await searchParams).code ?? "").trim().toUpperCase().slice(0, 15);
  const valid = /^HL-[0-9A-F]{12}$/.test(code);
  const team = valid ? await ticketTeam(code, me.id) : undefined;
  const h = await headers();
  // The QR points back at this admin app, so it must carry the address phones can reach.
  const link = team && configured() ? await ticketLink(code, `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`) : null;
  const status =
    team?.status === "revoked"
      ? (["Revoked · ticket says so", "error"] as const)
      : team?.checked_in_at
        ? (["Already checked in", "info"] as const)
        : team?.waitlisted
          ? (["Waitlisted · ticket says so", "warning"] as const)
          : (["Confirmed", "success"] as const);

  return (
    <>
      <PageHeader
        title="Tickets"
        description={`Look up a team by its HL- code and put its ticket on screen. Whoever scans the QR downloads that team's ticket, so show it only to that team. Each link works for ${LINK_MINUTES} minutes.`}
      />
      <Panel>
        <form className="flex flex-wrap items-center gap-2 p-3">
          <label className="relative min-w-[200px] flex-1">
            <span className="sr-only">Team code</span>
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 size-[15px] -translate-y-1/2 text-[color:var(--bjork-text-soft)]"
            />
            <input
              name="code"
              defaultValue={code}
              required
              autoComplete="off"
              spellCheck={false}
              placeholder="HL-1A2B3C4D5E6F"
              className={`${fieldClass} pl-9 font-mono uppercase`}
            />
          </label>
          <button className={`${button} bg-[var(--bjork-text)] text-[color:var(--bjork-inverted-text)]`}>Show ticket</button>
        </form>
      </Panel>

      {code && !team ? (
        <Empty>{valid ? `No team has the code ${code}.` : "Team codes look like HL-1A2B3C4D5E6F."}</Empty>
      ) : team && !link ? (
        <Empty>Ticket links are not configured: set APPLICANTS_ORIGIN and the applicants TOKEN_SECRET on the admin app (the ticket's check-in QR needs both).</Empty>
      ) : team && link ? (
        <Panel className="grid items-center gap-6 p-5 @3xl/main:grid-cols-[minmax(0,1fr)_auto] @3xl/main:p-8">
          <div className="min-w-0">
            <p className="font-mono text-[12px] text-[color:var(--bjork-text-muted)]">{code}</p>
            <h2 className="mt-1 text-[28px] font-semibold leading-tight tracking-[-0.025em]">{team.team_name}</h2>
            <div className="mt-3">
              <Badge tone={status[1]}>{status[0]}</Badge>
            </div>
            <p className="mt-5 text-[14px] text-[color:var(--bjork-text-medium)]">
              Scan with a phone camera to download the ticket. Link expires {when(link.expires)}; reload for a new one.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              {(["png", "pdf"] as const).map((f) => (
                <a
                  key={f}
                  href={`${link.url}&format=${f}`}
                  className={`${button} border border-[color:var(--bjork-border)] bg-[var(--bjork-surface)] hover:bg-[var(--bjork-surface-hover)]`}
                >
                  <Download aria-hidden="true" className="size-4" />
                  {f.toUpperCase()}
                </a>
              ))}
            </div>
          </div>
          {/* White quiet zone so phone cameras read it off a dark screen. The SVG is generated server-side from our own URL. */}
          <div
            role="img"
            aria-label={`QR code to download ${team.team_name}'s ticket`}
            className="mx-auto w-full max-w-[340px] rounded-[16px] bg-white p-3 [&>svg]:block [&>svg]:h-auto [&>svg]:w-full"
            dangerouslySetInnerHTML={{ __html: link.qr }}
          />
        </Panel>
      ) : null}
    </>
  );
}
