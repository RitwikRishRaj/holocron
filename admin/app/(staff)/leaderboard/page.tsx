import { currentStaff } from "@/lib/session";
import { can, isAdmin } from "@/lib/roles";
import { listSubmissions } from "@/lib/ops";
import { COMPLIANCE, MAX, RUBRIC, categoryTotals, classify } from "@/lib/rubric";
import { Badge, PageHeader, Panel, td, th } from "@/components/ui/page";

export default async function Leaderboard() {
  const me = await currentStaff();
  if (!me || !can(me.roles, "/leaderboard")) return null;
  const all = await listSubmissions(isAdmin(me.roles));
  const board = all
    .filter((s) => s.scores)
    .map((s) => ({ ...s, total: s.scores!.reduce((a, b) => a + b, 0), cats: categoryTotals(s.scores!) }))
    .sort((a, b) => b.total - a.total);
  // Equal totals share a rank (1, 1, 3); the rubric has no tie-break rule.
  const rank = (i: number) => board.findIndex((r) => r.total === board[i].total) + 1;
  return (
    <>
      <PageHeader
        title="Leaderboard"
        description={`${board.length} of ${all.length} submissions scored, out of ${MAX}. Compliance is shown beside the score, never deducted from it.`}
      />
      {board.length === 0 ? (
        <div className="grid min-h-[240px] place-items-center rounded-[16px] border border-dashed border-[color:var(--bjork-border-strong)] text-[13px] text-[color:var(--bjork-text-muted)]">
          No scores yet.
        </div>
      ) : (
        <Panel>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[13.5px]">
              <caption className="sr-only">Teams ranked by evaluation score</caption>
              <thead className="bg-[var(--bjork-panel)]">
                <tr className="border-b border-[color:var(--bjork-border)]">
                  <th scope="col" className={th}>#</th>
                  <th scope="col" className={th}>Team</th>
                  <th scope="col" className={th}>Score</th>
                  {RUBRIC.map((c, i) => (
                    <th key={c.category} scope="col" title={c.category} className={`${th} hidden text-right @4xl/main:table-cell`}>
                      C{i + 1}
                    </th>
                  ))}
                  <th scope="col" className={th}>Compliance</th>
                  <th scope="col" className={`${th} hidden @3xl/main:table-cell`}>Evaluator</th>
                </tr>
              </thead>
              <tbody>
                {board.map((r, i) => (
                  <tr key={r.submission_no} className="border-b border-[color:var(--bjork-border)] last:border-b-0">
                    <td className={`${td} font-mono tabular-nums text-[color:var(--bjork-text-muted)]`}>{rank(i)}</td>
                    <td className={td}>
                      <span className="font-medium">{r.team_name ?? `Submission #${r.submission_no}`}</span>
                      {r.public_registration_id && (
                        <span className="block font-mono text-[11.5px] text-[color:var(--bjork-text-muted)]">
                          #{r.submission_no} · {r.public_registration_id}
                        </span>
                      )}
                    </td>
                    <td className={`${td} min-w-[180px]`}>
                      <span className="flex items-center gap-3">
                        <span className="w-14 font-semibold tabular-nums">
                          {r.total}
                          <span className="font-normal text-[color:var(--bjork-text-muted)]">/{MAX}</span>
                        </span>
                        <span className="text-[12px] text-[color:var(--bjork-text-muted)]">{classify(r.total)}</span>
                      </span>
                      <span aria-hidden="true" className="mt-1.5 block h-1 w-full max-w-[160px] overflow-hidden rounded-full bg-[var(--bjork-surface-active)]">
                        <span className="block h-full rounded-full bg-[var(--bjork-accent)]" style={{ width: `${(r.total / MAX) * 100}%` }} />
                      </span>
                    </td>
                    {r.cats.map((v, c) => (
                      <td key={c} className={`${td} hidden text-right font-mono text-[12.5px] tabular-nums text-[color:var(--bjork-text-medium)] @4xl/main:table-cell`}>
                        {v}
                      </td>
                    ))}
                    <td className={td}>
                      <Badge tone={COMPLIANCE[r.compliance].tone}>{COMPLIANCE[r.compliance].label}</Badge>
                    </td>
                    <td className={`${td} hidden text-[color:var(--bjork-text-medium)] @3xl/main:table-cell`}>{r.evaluator ?? "Removed account"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="border-t border-[color:var(--bjork-border)] px-4 py-2.5 text-[12px] text-[color:var(--bjork-text-muted)]">
            {RUBRIC.map((c, i) => `C${i + 1} ${c.category}`).join(" · ")} — each out of 15.
          </p>
        </Panel>
      )}
    </>
  );
}
