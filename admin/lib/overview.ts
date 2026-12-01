// Pure bucketing for the Overview page: daily counts in, chart points and KPIs out.
import type { DashboardKpi, DashboardPoint, DashboardRange } from "@/components/ui/app-dashboard-shell";

export type Daily = Record<string, { teams: number; members: number; checkins: number; revoked: number }>;
type Metric = keyof Daily[string];

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const SHAPE: Record<DashboardRange, { count: number; unit: "day" | "week" | "month" }> = {
  "7d": { count: 7, unit: "day" },
  "30d": { count: 30, unit: "day" },
  "90d": { count: 13, unit: "week" },
  "12m": { count: 12, unit: "month" },
};

const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);

/** Inclusive [from, to] ISO day span of bucket `i`, shifted back `periods` whole ranges. */
function span(range: DashboardRange, today: Date, i: number, periods: number): [string, string] {
  const { count, unit } = SHAPE[range];
  if (unit === "month") {
    const m = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - (count - 1 - i) - periods * count, 1));
    const end = new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 0));
    return [iso(m), iso(end)];
  }
  const step = unit === "week" ? 7 : 1;
  const end = addDays(today, -(count - 1 - i) * step - periods * count * step);
  return [iso(addDays(end, -(step - 1))), iso(end)];
}

function sum(daily: Daily, metric: Metric, [from, to]: [string, string]) {
  let total = 0;
  for (const day in daily) if (day >= from && day <= to) total += daily[day][metric];
  return total;
}

export function buildSeries(daily: Daily, range: DashboardRange, today: Date) {
  const { count, unit } = SHAPE[range];
  const bucket = (metric: Metric, periods: number) =>
    Array.from({ length: count }, (_, i) => sum(daily, metric, span(range, today, i, periods)));

  const points: DashboardPoint[] = bucket("teams", 0).map((current, i) => {
    const [, to] = span(range, today, i, 0);
    const d = new Date(`${to}T00:00:00Z`);
    const short = `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
    return {
      label:
        unit === "month"
          ? `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`
          : unit === "week"
            ? `Week ending ${short}`
            : `${short}, ${d.getUTCFullYear()}`,
      tick: unit === "month" ? MONTHS[d.getUTCMonth()] : short,
      current,
      previous: sum(daily, "teams", span(range, today, i, 1)),
    };
  });

  const kpi = (id: Metric, label: string, lowerIsBetter = false): DashboardKpi => {
    const spark = bucket(id, 0);
    const prior = bucket(id, 1);
    return {
      id,
      label,
      value: spark.reduce((a, b) => a + b, 0),
      previous: prior.reduce((a, b) => a + b, 0),
      format: "number",
      lowerIsBetter,
      spark,
    };
  };

  return {
    points,
    kpis: [
      kpi("teams", "Teams registered"),
      kpi("members", "Members registered"),
      kpi("checkins", "Teams checked in"),
      kpi("revoked", "Revocations", true),
    ],
  };
}

/** Smallest range that still covers the first recorded day, so the chart scales itself. */
export function autoRange(daily: Daily, today: Date): DashboardRange {
  const first = Object.keys(daily).sort()[0];
  if (!first) return "7d";
  const days = (today.getTime() - new Date(`${first}T00:00:00Z`).getTime()) / 86_400_000 + 1;
  return days <= 7 ? "7d" : days <= 30 ? "30d" : days <= 91 ? "90d" : "12m";
}
