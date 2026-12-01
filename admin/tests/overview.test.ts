import { describe, expect, it } from "vitest";
import { autoRange, buildSeries, type Daily } from "../lib/overview";

const row = (teams: number, checkins = 0, revoked = 0) => ({ teams, members: teams * 3, checkins, revoked });
const today = new Date("2026-12-22T00:00:00Z");
const daily: Daily = {
  "2026-12-22": row(2, 5),
  "2026-12-16": row(1, 0, 1),
  "2026-12-15": row(4), // previous 7-day window
  "2026-11-30": row(3), // in 30d, not 7d
  "2025-12-10": row(9), // a year back: only the 12m prior period
};

describe("overview series", () => {
  it("buckets days into the range and the prior range", () => {
    const s = buildSeries(daily, "7d", today);
    expect(s.points).toHaveLength(7);
    expect(s.points.at(-1)).toMatchObject({ tick: "Dec 22", current: 2 });
    expect(s.points[0]).toMatchObject({ tick: "Dec 16", current: 1, previous: 0 });
    expect(s.points.at(-1)!.previous).toBe(4); // Dec 15 is exactly one week before Dec 22
    const [teams, members, checkins, revoked] = s.kpis;
    expect([teams.value, teams.previous]).toEqual([3, 4]);
    expect(members.value).toBe(9);
    expect(checkins.value).toBe(5);
    expect(revoked).toMatchObject({ value: 1, lowerIsBetter: true });
  });
  it("uses weeks for 90 days and calendar months for 12 months", () => {
    const q = buildSeries(daily, "90d", today);
    expect(q.points).toHaveLength(13);
    expect(q.kpis[0].value).toBe(10);
    const y = buildSeries(daily, "12m", today);
    expect(y.points.map((p) => p.tick).slice(-2)).toEqual(["Nov", "Dec"]);
    expect(y.points.at(-1)).toMatchObject({ current: 7, previous: 9 });
  });
  it("picks the smallest range covering the first recorded day", () => {
    expect(autoRange({}, today)).toBe("7d");
    expect(autoRange({ "2026-12-16": row(1) }, today)).toBe("7d");
    expect(autoRange({ "2026-12-15": row(1) }, today)).toBe("30d");
    expect(autoRange({ "2026-10-01": row(1) }, today)).toBe("90d");
    expect(autoRange(daily, today)).toBe("12m");
  });
});
