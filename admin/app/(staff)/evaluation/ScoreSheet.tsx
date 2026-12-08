"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Check } from "lucide-react";
import { BlockButton, fieldClass } from "@/components/ui/app-dashboard-shell-utils/app-block-kit";
import { Badge, Panel } from "@/components/ui/page";
import { COMPLIANCE, CRITERIA, MAX, RUBRIC, SCALE, classify, type Compliance } from "@/lib/rubric";
import type { Submission } from "@/lib/ops";
import { cn } from "@/lib/utils";
import { saveEvaluation } from "../../actions";

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

export function ScoreSheet({ submission: s, editable }: { submission: Submission; editable: boolean }) {
  const router = useRouter();
  const [scores, setScores] = useState<(number | null)[]>(s.scores ?? CRITERIA.map(() => null)),
    [compliance, setCompliance] = useState<Compliance>(s.compliance),
    [notes, setNotes] = useState(s.eval_notes ?? ""),
    [error, setError] = useState(""),
    [saved, setSaved] = useState(false),
    [busy, setBusy] = useState(false);
  const filled = scores.filter((v) => v !== null).length;
  const total = scores.reduce<number>((a, v) => a + (v ?? 0), 0);
  const complete = filled === CRITERIA.length;

  async function save() {
    setBusy(true);
    setError("");
    setSaved(false);
    const r = await saveEvaluation(s.submission_no, { scores, compliance, notes });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setSaved(Boolean(s.evaluated_at));
    // A fresh score moves on to the next project in the queue; an edit stays put.
    if (!s.evaluated_at) router.push("/evaluation");
  }

  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <Panel className="p-5 @3xl/main:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-[19px] font-semibold tracking-[-0.015em]">{s.team_name ?? `Submission #${s.submission_no}`}</h2>
            <p className="mt-1 font-mono text-[12px] text-[color:var(--bjork-text-muted)]">
              {s.public_registration_id ? `#${s.submission_no} · ${s.public_registration_id} · ` : ""}submitted {when(s.submitted_at)}
              {s.evaluated_at && ` · scored ${when(s.evaluated_at)}${s.evaluator ? ` by ${s.evaluator}` : ""}`}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {[
              ["Repository", s.repo_url],
              ["Live site", s.live_url],
            ].map(([label, href]) => (
              <a
                key={label}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="group inline-flex h-8 items-center gap-1.5 rounded-[9px] border border-[color:var(--bjork-border)] bg-[var(--bjork-surface)] pl-3 pr-2 text-[13px] font-medium shadow-[var(--bjork-shadow-soft)] transition-colors hover:bg-[var(--bjork-surface-hover)] focus-visible:outline-2 focus-visible:outline-[color:var(--bjork-accent)]"
              >
                {label}
                <ArrowUpRight
                  aria-hidden="true"
                  className="size-3.5 transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover:-translate-y-px group-hover:translate-x-px"
                />
              </a>
            ))}
          </div>
        </div>
        <p className="mt-4 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-[color:var(--bjork-text-soft)]">
          {SCALE.map(([n, label]) => (
            <span key={n}>
              <span className="text-[color:var(--bjork-text-medium)]">{n}</span> {label}
            </span>
          ))}
        </p>
      </Panel>

      {RUBRIC.map((category, c) => {
        const sub = [0, 1, 2].reduce((a, k) => a + (scores[c * 3 + k] ?? 0), 0);
        return (
          <Panel key={category.category} aria-labelledby={`cat-${c}`}>
            <div className="flex items-baseline justify-between gap-3 border-b border-[color:var(--bjork-border)] px-5 py-3.5">
              <h3 id={`cat-${c}`} className="text-[14px] font-semibold">
                <span className="mr-2 font-mono text-[11px] text-[color:var(--bjork-text-soft)]">0{c + 1}</span>
                {category.category}
              </h3>
              <span className="font-mono text-[12px] tabular-nums text-[color:var(--bjork-text-muted)]">{sub} / 15</span>
            </div>
            <ol className="divide-y divide-[color:var(--bjork-border)]">
              {category.criteria.map(([name, detail], k) => {
                const i = c * 3 + k;
                return (
                  <li key={name} className="grid gap-3 px-5 py-4 @3xl/main:grid-cols-[minmax(0,1fr)_auto] @3xl/main:items-center @3xl/main:gap-6">
                    <div className="min-w-0">
                      <p id={`crit-${i}`} className="text-[13.5px] font-medium">{name}</p>
                      <p className="mt-0.5 text-[12.5px] leading-relaxed text-[color:var(--bjork-text-muted)]">{detail}</p>
                    </div>
                    <div role="radiogroup" aria-labelledby={`crit-${i}`} className="flex gap-1">
                      {SCALE.map(([n, label]) => (
                        <label
                          key={n}
                          title={label}
                          className={cn(
                            // relative: the visually hidden radio must scroll with <main>, or focusing it scrolls the whole shell.
                            "relative grid size-9 place-items-center rounded-[8px] border border-[color:var(--bjork-border)] font-mono text-[13px] tabular-nums transition-[background-color,color,border-color,transform] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] has-focus-visible:outline-2 has-focus-visible:outline-[color:var(--bjork-accent)]",
                            editable ? "cursor-pointer hover:bg-[var(--bjork-surface-hover)] active:scale-[0.96]" : "opacity-60",
                            scores[i] === n &&
                              "border-[color:var(--bjork-text)] bg-[var(--bjork-text)] text-[color:var(--bjork-inverted-text)] opacity-100 hover:bg-[var(--bjork-text)]",
                          )}
                        >
                          <input
                            type="radio"
                            name={`c${i}`}
                            value={n}
                            checked={scores[i] === n}
                            disabled={!editable}
                            onChange={() => setScores((all) => all.map((v, j) => (j === i ? n : v)))}
                            className="sr-only"
                            aria-label={`${n}: ${label}`}
                          />
                          {n}
                        </label>
                      ))}
                    </div>
                  </li>
                );
              })}
            </ol>
          </Panel>
        );
      })}

      <Panel className="grid gap-5 p-5 @3xl/main:p-6">
        <fieldset disabled={!editable}>
          <legend className="text-[14px] font-semibold">Anti-cheating compliance</legend>
          <p className="mt-0.5 text-[12.5px] text-[color:var(--bjork-text-muted)]">Recorded separately from the score.</p>
          <div className="mt-3 grid gap-2 @2xl/main:grid-cols-2">
            {(Object.keys(COMPLIANCE) as Compliance[]).map((key) => (
              <label
                key={key}
                className="flex cursor-pointer gap-3 rounded-[12px] border border-[color:var(--bjork-border)] p-3 transition-colors hover:bg-[var(--bjork-surface-hover)] has-checked:border-[color:var(--bjork-text)] has-checked:bg-[var(--bjork-surface-active)] has-focus-visible:outline-2 has-focus-visible:outline-[color:var(--bjork-accent)]"
              >
                <input
                  type="radio"
                  name="compliance"
                  checked={compliance === key}
                  onChange={() => setCompliance(key)}
                  className="mt-0.5 size-3.5 accent-[var(--bjork-text)]"
                />
                <span>
                  <span className="block text-[13px] font-medium">{COMPLIANCE[key].label}</span>
                  <span className="block text-[12px] text-[color:var(--bjork-text-muted)]">{COMPLIANCE[key].detail}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <label className="grid gap-1.5 text-[14px] font-semibold">
          Evaluator observations
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            disabled={!editable}
            maxLength={4000}
            rows={4}
            className={cn(fieldClass, "h-auto py-2.5 font-normal leading-relaxed")}
          />
        </label>
      </Panel>

      {/* Running total stays in view while scoring. */}
      <div className="sticky bottom-3 z-10 flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-[color:var(--bjork-border-strong)] bg-[var(--bjork-menu)] px-5 py-3 shadow-[var(--bjork-shadow-menu)] backdrop-blur-xl">
        <div className="flex items-baseline gap-3">
          <span className="text-[26px] font-semibold leading-none tracking-[-0.03em] tabular-nums">
            {total}
            <span className="text-[14px] font-normal text-[color:var(--bjork-text-muted)]"> / {MAX}</span>
          </span>
          {complete ? (
            <Badge tone="info">{classify(total)}</Badge>
          ) : (
            <span className="text-[12.5px] tabular-nums text-[color:var(--bjork-text-muted)]">
              {filled} of {CRITERIA.length} scored
            </span>
          )}
        </div>
        <div className="flex items-center gap-3" aria-live="polite">
          {error && (
            <span role="alert" className="text-[13px] text-[color:var(--blk-error)]">
              {error}
            </span>
          )}
          {saved && <span className="text-[13px] text-[color:var(--blk-success)]">Scores updated.</span>}
          {editable ? (
            <BlockButton type="submit" disabled={busy || !complete}>
              <Check aria-hidden="true" />
              {s.evaluated_at ? "Update scores" : "Save and next"}
            </BlockButton>
          ) : (
            s.evaluated_at && <Badge>Locked · only a superadmin can change it</Badge>
          )}
        </div>
      </div>
    </form>
  );
}
