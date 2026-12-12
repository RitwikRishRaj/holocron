"use client";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { setCheckInHalf } from "../../actions";

// Superadmin only. Second half admits only teams that checked in during the first half.
export function HalfSwitch({ half }: { half: 1 | 2 }) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function pick(next: 1 | 2) {
    if (next === half) return;
    if (next === 2 && !confirm("Start the second half? From now on only teams that checked in during the first half can check in."))
      return;
    setBusy(true);
    const r = await setCheckInHalf(next);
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
      <div role="radiogroup" aria-label="Check-in half" className="inline-flex rounded-full border border-[color:var(--bjork-border)] bg-[var(--bjork-surface)] p-0.5">
        {([1, 2] as const).map((h) => (
          <button
            key={h}
            type="button"
            role="radio"
            aria-checked={half === h}
            disabled={busy}
            onClick={() => pick(h)}
            className={cn(
              "cursor-pointer rounded-full px-3 py-1 text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[color:var(--bjork-accent)] disabled:opacity-50",
              half === h ? "bg-[var(--bjork-text)] text-[color:var(--bjork-inverted-text)]" : "hover:bg-[var(--bjork-surface-hover)]",
            )}
          >
            {h === 1 ? "First half" : "Second half"}
          </button>
        ))}
      </div>
    </div>
  );
}
