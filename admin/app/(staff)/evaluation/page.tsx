import Link from "next/link";
import { currentStaff } from "@/lib/session";
import { can, isAdmin } from "@/lib/roles";
import { balance, listEvaluators, listSubmissions } from "@/lib/ops";
import { MAX } from "@/lib/rubric";
import { cn } from "@/lib/utils";
import { Badge, PageHeader, Panel } from "@/components/ui/page";
import { ScoreSheet } from "./ScoreSheet";
import { EvaluateToggle } from "./EvaluateToggle";

const sum = (s: number[]) => s.reduce((a, b) => a + b, 0);

export default async function Evaluation({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const me = await currentStaff();
  if (!me || !can(me.roles, "/evaluation")) return null;
  const evaluator = me.roles.includes("evaluator"),
    admin = isAdmin(me.roles),
    superadmin = me.roles.includes("superadmin");
  // Loading the page settles the queues, so new, removed or re-roled evaluators are picked up here.
  await balance();
  const [all, evaluators] = await Promise.all([listSubmissions(admin), listEvaluators()]);
  const pendingOf = (id: string) => all.filter((s) => s.evaluator_id === id && !s.evaluated_at).length;
  const mine = all.filter((s) => s.evaluator_id === me.id);
  const queue = mine.filter((s) => !s.evaluated_at),
    // Superadmins review every scored project; evaluators see only their own, locked.
    scored = superadmin ? all.filter((s) => s.evaluated_at) : mine.filter((s) => s.evaluated_at);
  // Evaluators work their own queue; other admins see every submission.
  const list = evaluator ? [...queue, ...scored] : all;
  const wanted = Number((await searchParams).n);
  const current = list.find((s) => s.submission_no === wanted) ?? (evaluator ? queue[0] : undefined);

  const item = (s: (typeof all)[number]) => {
    const active = s === current;
    return (
      <li key={s.submission_no}>
        <Link
          href={`/evaluation?n=${s.submission_no}`}
          aria-current={active ? "page" : undefined}
          className={cn(
            "flex items-center justify-between gap-3 rounded-[10px] px-3 py-2.5 transition-colors duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] hover:bg-[var(--bjork-surface-hover)] focus-visible:outline-2 focus-visible:outline-[color:var(--bjork-accent)]",
            active && "bg-[var(--bjork-surface-active)]",
          )}
        >
          <span className="min-w-0">
            <span className="block truncate text-[13.5px] font-medium">{s.team_name ?? `Submission #${s.submission_no}`}</span>
            {admin && (
              <span className="block truncate font-mono text-[11px] text-[color:var(--bjork-text-muted)]">
                #{s.submission_no} · {evaluator ? s.public_registration_id : (s.evaluator ?? "Unassigned")}
              </span>
            )}
          </span>
          {s.scores ? (
            <span className="shrink-0 font-mono text-[12px] tabular-nums text-[color:var(--bjork-text-medium)]">
              {sum(s.scores)}/{MAX}
            </span>
          ) : (
            <span aria-label="Not scored" className="size-1.5 shrink-0 rounded-full bg-[var(--bjork-accent)]" />
          )}
        </Link>
      </li>
    );
  };

  return (
    <>
      <PageHeader
        title="Evaluation"
        description={
          evaluator
            ? "Score each project on the 18 rubric criteria, out of 90. Submissions are dealt so every evaluator's queue stays the same size, within one."
            : "Every submission and who holds it. Opt in to evaluation to get a queue of your own."
        }
      >
        <div className="flex items-center gap-6">
          {admin && <EvaluateToggle on={evaluator} />}
          {evaluator && (
            <p className="text-right">
              <span className="block text-[26px] font-semibold leading-none tracking-[-0.03em] tabular-nums">
                {queue.length}
              </span>
              <span className="text-[12px] text-[color:var(--bjork-text-muted)]">in your queue</span>
            </p>
          )}
        </div>
      </PageHeader>

      <section aria-label="Queue sizes" className="flex flex-wrap gap-1.5">
        {evaluators.length ? (
          evaluators.map((e) => (
            <span
              key={e.id}
              className={cn(
                "inline-flex h-7 items-center gap-2 rounded-full border border-[color:var(--bjork-border)] px-3 text-[12px]",
                e.id === me.id && "border-[color:var(--bjork-border-strong)] bg-[var(--bjork-surface-active)]",
              )}
            >
              {e.username}
              <span className="font-mono tabular-nums text-[color:var(--bjork-text-muted)]">{pendingOf(e.id)}</span>
            </span>
          ))
        ) : (
          <Badge tone="warning">No evaluators yet: give someone the evaluator role, or opt in</Badge>
        )}
      </section>

      {all.length === 0 ? (
        <div className="grid min-h-[240px] place-items-center rounded-[16px] border border-dashed border-[color:var(--bjork-border-strong)] text-[13px] text-[color:var(--bjork-text-muted)]">
          No submissions yet.
        </div>
      ) : (
        <div className="grid items-start gap-3 @4xl/main:grid-cols-[260px_minmax(0,1fr)]">
          <Panel className="p-2 @4xl/main:sticky @4xl/main:top-4">
            <nav aria-label={evaluator ? "Your submissions" : "All submissions"}>
              {evaluator && (
                <h2 className="px-3 pb-1 pt-2 font-mono text-[10.5px] uppercase tracking-[0.08em] text-[color:var(--bjork-text-soft)]">
                  Queue · {queue.length}
                </h2>
              )}
              <ul>{(evaluator ? queue : list).map(item)}</ul>
              {evaluator && queue.length === 0 && (
                <p className="px-3 py-2 text-[12.5px] text-[color:var(--bjork-text-muted)]">Queue clear.</p>
              )}
              {evaluator && scored.length > 0 && (
                <>
                  <h2 className="px-3 pb-1 pt-4 font-mono text-[10.5px] uppercase tracking-[0.08em] text-[color:var(--bjork-text-soft)]">
                    {superadmin ? "All scored" : "Scored"} · {scored.length}
                  </h2>
                  <ul>{scored.map(item)}</ul>
                </>
              )}
            </nav>
          </Panel>
          {current ? (
            <ScoreSheet
              key={`${current.submission_no}:${current.evaluated_at}`}
              submission={current}
              editable={current.evaluated_at ? superadmin : evaluator}
            />
          ) : (
            <div className="grid min-h-[240px] place-items-center rounded-[16px] border border-dashed border-[color:var(--bjork-border-strong)] text-[13px] text-[color:var(--bjork-text-muted)]">
              {evaluator ? "Nothing waiting for you." : "Pick a submission to read its scores."}
            </div>
          )}
        </div>
      )}
    </>
  );
}
