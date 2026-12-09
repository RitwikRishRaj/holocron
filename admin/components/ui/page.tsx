import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Page title block: editorial serif heading, muted one-line description, optional actions on the right. */
export function PageHeader({
  title,
  description,
  children,
}: {
  title: string;
  description?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h1 className="font-bjork-display text-[30px] italic leading-none tracking-[-0.02em] @3xl:text-[36px]">
          {title}
        </h1>
        {description && (
          <p className="mt-2.5 max-w-[62ch] text-[13.5px] leading-relaxed text-[color:var(--bjork-text-muted)]">
            {description}
          </p>
        )}
      </div>
      {children}
    </div>
  );
}

export function Panel({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLElement>) {
  return (
    <section
      className={cn(
        "min-w-0 rounded-[16px] border border-[color:var(--bjork-border)] bg-[var(--bjork-surface)] shadow-[var(--bjork-shadow-surface)]",
        className,
      )}
      {...props}
    >
      {children}
    </section>
  );
}

const TONES = {
  neutral: "bg-[var(--bjork-surface-active)] text-[color:var(--bjork-text-muted)]",
  success: "bg-[var(--blk-success-soft)] text-[color:var(--blk-success)]",
  warning: "bg-[var(--blk-warning-soft)] text-[color:var(--blk-warning)]",
  error: "bg-[var(--blk-error-soft)] text-[color:var(--blk-error)]",
  info: "bg-[var(--blk-info-soft)] text-[color:var(--blk-info)]",
};

export function Badge({
  tone = "neutral",
  children,
}: {
  tone?: keyof typeof TONES;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2 py-[3px] text-[10.5px] font-medium uppercase tracking-[0.06em]",
        TONES[tone],
      )}
    >
      {children}
    </span>
  );
}

/** Table header cell / body cell styles shared by the data tables. */
export const th =
  "px-4 py-2.5 text-left font-mono text-[10.5px] font-medium uppercase tracking-[0.08em] text-[color:var(--bjork-text-soft)]";
export const td = "px-4 py-3 align-middle";

/** Dashed placeholder for an empty list or panel. */
export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-[240px] place-items-center rounded-[16px] border border-dashed border-[color:var(--bjork-border-strong)] text-[13px] text-[color:var(--bjork-text-muted)]">
      {children}
    </div>
  );
}

/** Date and time as staff read it: IST, e.g. "9 Dec 2026, 3:29 pm". */
export const when = (iso: string | Date) =>
  new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
