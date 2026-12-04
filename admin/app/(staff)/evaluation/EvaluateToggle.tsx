"use client";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { setEvaluating } from "../../actions";

// Admins and superadmins get a queue only while this is on; turning it off hands their unscored work back.
export function EvaluateToggle({ on }: { on: boolean }) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function flip() {
    if (on && !confirm("Stop evaluating? Your unscored submissions go back to the other evaluators.")) return;
    setBusy(true);
    const r = await setEvaluating(!on);
    setBusy(false);
    setError(r.ok ? "" : r.error);
  }
  return (
    <div className="flex items-center gap-3">
      {error && (
        <span role="alert" className="text-[12.5px] text-[color:var(--blk-error)]">
          {error}
        </span>
      )}
      <button
        type="button"
        role="switch"
        aria-checked={on}
        disabled={busy}
        onClick={flip}
        className="inline-flex cursor-pointer items-center gap-2.5 rounded-full border border-[color:var(--bjork-border)] bg-[var(--bjork-surface)] py-1 pl-3 pr-1 text-[13px] font-medium shadow-[var(--bjork-shadow-soft)] transition-colors hover:bg-[var(--bjork-surface-hover)] focus-visible:outline-2 focus-visible:outline-[color:var(--bjork-accent)] disabled:opacity-50"
      >
        I&apos;m evaluating
        <span
          aria-hidden="true"
          className={cn(
            "relative h-5 w-9 rounded-full transition-colors duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]",
            on ? "bg-[var(--bjork-accent)]" : "bg-[var(--bjork-surface-active)]",
          )}
        >
          <span
            className={cn(
              "absolute top-0.5 left-0.5 size-4 rounded-full bg-white shadow-sm transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]",
              on && "translate-x-4",
            )}
          />
        </span>
      </button>
    </div>
  );
}
