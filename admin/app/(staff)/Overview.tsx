"use client";
import { useMemo } from "react";
import { FileUp, Hourglass } from "lucide-react";
import {
  ChannelBreakdown,
  KpiCard,
  RANGES,
  RevenueChart,
} from "@/components/ui/app-dashboard-shell";
import { PageHeader } from "@/components/ui/page";
import { autoRange, buildSeries, type Daily } from "@/lib/overview";

const count = new Intl.NumberFormat("en-IN");
const fmt = (v: number) => count.format(Math.round(v));
const card =
  "flex min-w-0 flex-col rounded-[16px] border border-[color:var(--bjork-border)] bg-[var(--bjork-surface)] p-3.5 shadow-[var(--bjork-shadow-surface)] @3xl/main:p-4";

export function Overview({
  daily,
  today,
  years,
  cap,
  confirmed,
  waitlisted,
  submitted,
  scored,
}: {
  daily: Daily;
  today: string;
  years: { label: string; value: number }[];
  cap: number;
  confirmed: number;
  waitlisted: number;
  submitted: number;
  scored: number;
}) {
  // The range follows the data (first registration to today); there is no range picker.
  const { range, series } = useMemo(() => {
    const now = new Date(`${today}T00:00:00Z`);
    const range = autoRange(daily, now);
    return { range, series: buildSeries(daily, range, now) };
  }, [daily, today]);
  const rangeLong = RANGES.find((r) => r.id === range)!.long;
  const filled = Math.min(100, (confirmed / cap) * 100);
  return (
    <>
      <PageHeader
        title="Overview"
        description={`${rangeLong}, sized to the data · compared with the period before. Counted in IST.`}
      />
      <section
        aria-label="Key metrics"
        className="grid grid-cols-2 gap-2.5 @2xl/main:grid-cols-3 @3xl/main:gap-3"
      >
        {series.kpis.map((kpi) => (
          <KpiCard key={kpi.id} kpi={kpi} format={fmt} />
        ))}
        <article className={card}>
          <h3 className="flex items-center gap-1.5 text-[12.5px] font-medium text-[color:var(--bjork-text-muted)]">
            <Hourglass aria-hidden="true" className="size-3.5" />
            Waitlist
          </h3>
          <p className="mt-3 text-[26px] font-semibold leading-none tracking-[-0.03em] tabular-nums">
            {fmt(waitlisted)}
          </p>
          <div
            role="meter"
            aria-label="Confirmed places filled"
            aria-valuemin={0}
            aria-valuemax={cap}
            aria-valuenow={confirmed}
            className="mt-3 h-1.5 overflow-hidden rounded-full bg-[var(--bjork-surface-active)]"
          >
            <div className="h-full rounded-full bg-[var(--bjork-accent)]" style={{ width: `${filled}%` }} />
          </div>
          <p className="mt-2 text-[12px] tabular-nums text-[color:var(--bjork-text-muted)]">
            {confirmed > cap
              ? `${fmt(confirmed)} confirmed: ${cap} automatic, ${confirmed - cap} admitted by hand`
              : `${fmt(confirmed)} of ${cap} places confirmed`}
            {confirmed >= cap ? "; new teams join the waitlist" : ""}
          </p>
        </article>
        <article className={card}>
          <h3 className="flex items-center gap-1.5 text-[12.5px] font-medium text-[color:var(--bjork-text-muted)]">
            <FileUp aria-hidden="true" className="size-3.5" />
            Submissions
          </h3>
          <p className="mt-3 text-[26px] font-semibold leading-none tracking-[-0.03em] tabular-nums">
            {fmt(submitted)}
          </p>
          <div
            role="meter"
            aria-label="Submissions scored"
            aria-valuemin={0}
            aria-valuemax={submitted}
            aria-valuenow={scored}
            className="mt-3 h-1.5 overflow-hidden rounded-full bg-[var(--bjork-surface-active)]"
          >
            <div
              className="h-full rounded-full bg-[var(--blk-success)]"
              style={{ width: `${submitted ? (scored / submitted) * 100 : 0}%` }}
            />
          </div>
          <p className="mt-2 text-[12px] tabular-nums text-[color:var(--bjork-text-muted)]">
            {fmt(scored)} scored · {fmt(submitted - scored)} awaiting evaluation
          </p>
        </article>
      </section>
      <div className="grid grid-cols-1 gap-3 @5xl/main:grid-cols-[minmax(0,1fr)_300px]">
        <RevenueChart
          key={range}
          title="Team registrations"
          points={series.points}
          rangeLabel={rangeLong}
          money={fmt}
          compact={fmt}
          animate
        />
        {years.length ? (
          <ChannelBreakdown title="Active members by year" channels={years} money={fmt} />
        ) : (
          <section className="grid place-items-center rounded-[16px] border border-dashed border-[color:var(--bjork-border-strong)] p-6 text-center text-[13px] text-[color:var(--bjork-text-muted)]">
            No active members yet.
          </section>
        )}
      </div>
    </>
  );
}
