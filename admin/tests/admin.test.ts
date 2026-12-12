import { beforeAll, afterAll, beforeEach, describe, it, expect, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
const jar = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (k: string) => (jar.has(k) ? { value: jar.get(k) } : undefined),
    set: (k: string, v: string) => jar.set(k, v),
    delete: (k: string) => jar.delete(k),
  }),
  headers: async () => new Headers(),
}));
vi.mock("next/cache", () => ({ refresh: () => {} }));
vi.mock("next/navigation", () => ({ redirect: () => {} }));
vi.mock("../lib/db", async () => {
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { sql } = await import("drizzle-orm");
  const engine = new PGlite();
  const db = drizzle(engine);
  return {
    db,
    sql,
    engine,
    rows: async (q: Parameters<typeof db.execute>[0]) => (await db.execute(q)).rows,
  };
});
import { db, sql } from "../lib/db";
import * as ops from "../lib/ops";
import * as actions from "../app/actions";
import { currentStaff, logIn, logOut } from "../lib/session";
import { hash, passwordHash, passwordMatches } from "../lib/crypto";
import { can, tokenFrom } from "../lib/roles";
import { CRITERIA, MAX, categoryTotals, classify } from "../lib/rubric";

const engine = (db as unknown as { $client: { exec(s: string): Promise<unknown>; close(): Promise<void> } }).$client;
const MIGRATIONS = "../applicants/migrations";
let superId: string;

beforeAll(async () => {
  for (const file of (await readdir(MIGRATIONS)).sort())
    await engine.exec(await readFile(`${MIGRATIONS}/${file}`, "utf8"));
  superId = randomUUID();
  await db.execute(
    sql`INSERT INTO admin_users(id,username,password_hash,roles) VALUES(${superId},'boss',${passwordHash("111111")},'{superadmin}')`,
  );
}, 30000);
afterAll(() => engine.close());
beforeEach(async () => {
  jar.clear();
  await db.execute(sql`DELETE FROM rate_limits`);
});

// A team with three members and a ticket; returns the raw QR token.
async function seedTeam() {
  const team = randomUUID(),
    token = randomUUID().replaceAll("-", "").padEnd(43, "x"),
    publicId = `HL-${randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase()}`,
    roll = randomUUID().slice(0, 8);
  await db.transaction(async (tx) => {
    await tx.execute(
      sql`INSERT INTO teams(id,public_registration_id,normalized_team_name,team_name,access_hash,idempotency_hash,request_hash,terms_version,privacy_version,declarations,ticket_hash) VALUES(${team},${publicId},${roll},${"Crew " + roll},'h',${randomUUID()},'r','v','v','{}',${hash(token)})`,
    );
    for (const i of [0, 1, 2])
      await tx.execute(
        sql`INSERT INTO participants(id,team_id,team_name,position,full_name,roll_number,email,phone,academic_year,branch,is_team_leader) VALUES(${randomUUID()},${team},${"Crew " + roll},${i},'Builder',${roll + i},${roll + i + "@kiit.ac.in"},'9876543210',1,'CSE',${i === 0})`,
      );
  });
  return { publicId, token };
}

describe("roles", () => {
  it("lets admins open everything and others only their pages", () => {
    for (const page of ["/", "/evaluation", "/leaderboard", "/check-in", "/registrations", "/staff"] as const) {
      expect(can(["admin"], page)).toBe(true);
      expect(can(["superadmin"], page)).toBe(true);
    }
    expect(can(["evaluator"], "/")).toBe(true);
    expect(can(["evaluator"], "/evaluation")).toBe(true);
    expect(can(["evaluator"], "/check-in")).toBe(false);
    expect(can(["evaluator"], "/staff")).toBe(false);
    expect(can(["receptionist"], "/check-in")).toBe(true);
    expect(can(["receptionist"], "/registrations")).toBe(false);
    expect(can(["evaluator"], "/leaderboard")).toBe(true);
    expect(can(["superadmin"], "/tickets")).toBe(true);
    expect(can(["admin", "evaluator", "receptionist"], "/tickets")).toBe(false);
    expect(can(["receptionist"], "/leaderboard")).toBe(false);
    expect(can(["evaluator", "receptionist"], "/check-in")).toBe(true);
    expect(can(["evaluator", "receptionist"], "/evaluation")).toBe(true);
  });
  it("reads the token from a ticket QR URL or a bare token", () => {
    const t = "A".repeat(20) + "_-" + "b".repeat(21);
    expect(tokenFrom(`https://holocron.example/verify/${t}`)).toBe(t);
    expect(tokenFrom(`https://holocron.example/verify/${t}?x=1`)).toBe(t);
    expect(tokenFrom(t)).toBe(t);
    expect(tokenFrom("https://holocron.example/verify/short")).toBeNull();
  });
});

describe("staff", () => {
  it("creates hybrid accounts with the chosen name and a generated 6-digit PIN", async () => {
    const { username, pin } = await ops.createStaff("asha", ["evaluator", "receptionist"]);
    expect(username).toBe("asha");
    await expect(ops.createStaff("asha", ["admin"])).rejects.toThrow("already taken");
    expect(pin).toMatch(/^\d{6}$/);
    const [row] = (await db.execute(sql`SELECT roles,password_hash FROM admin_users WHERE username=${username}`)).rows as { roles: string[]; password_hash: string }[];
    expect(row.roles).toEqual(["evaluator", "receptionist"]);
    expect(passwordMatches(pin, row.password_hash)).toBe(true);
  });
  it("never changes or removes a superadmin, and allows several", async () => {
    await expect(ops.setRoles(superId, ["receptionist"])).rejects.toBeInstanceOf(ops.Refused);
    await expect(ops.removeStaff(superId)).rejects.toBeInstanceOf(ops.Refused);
    await db.execute(sql`INSERT INTO admin_users(id,username,password_hash,roles) VALUES(${randomUUID()},'boss2','x','{superadmin}')`);
    await expect(
      db.execute(sql`INSERT INTO admin_users(id,username,password_hash,roles) VALUES(${randomUUID()},'odd','x','{janitor}')`),
    ).rejects.toThrow();
  });
  it("updates roles and removal ends sessions", async () => {
    const { username, pin } = await ops.createStaff("mira", ["admin"]);
    expect(await logIn(username, pin)).toBe(true);
    const me = (await currentStaff())!;
    await ops.setRoles(me.id, ["receptionist"]);
    expect((await currentStaff())!.roles).toEqual(["receptionist"]);
    const ticket = await seedTeam();
    await ops.checkIn(ticket.token, me.id);
    await ops.removeStaff(me.id);
    expect(await currentStaff()).toBeUndefined();
    expect(await logIn(username, pin)).toBe(false);
    // The row is gone; the check-in it made keeps its time.
    expect((await db.execute(sql`SELECT 1 FROM admin_users WHERE id=${me.id}`)).rows).toHaveLength(0);
    expect((await ops.inspectTicket(ticket.token)).status).toBe("already_checked_in");
  });
});

describe("login", () => {
  it("accepts the right PIN, rejects a wrong one, and logs out", async () => {
    expect(await logIn("boss", "000000")).toBe(false);
    expect(await logIn("nobody", "111111")).toBe(false);
    expect(await logIn("boss", "111111")).toBe(true);
    expect((await currentStaff())!.roles).toEqual(["superadmin"]);
    await logOut();
    expect(await currentStaff()).toBeUndefined();
  });
  it("caps attempts per account", async () => {
    for (let i = 0; i < 8; i++) await logIn("boss", "000000");
    await expect(logIn("boss", "111111")).rejects.toBeInstanceOf(ops.Refused);
  });
});

describe("revocation and check-in", () => {
  it("admits registered teams once and never after revocation", async () => {
    const { publicId, token } = await seedTeam();
    expect((await ops.inspectTicket(token)).status).toBe("valid");
    const both = await Promise.allSettled([ops.checkIn(token, superId), ops.checkIn(token, superId)]);
    expect(both.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect((await ops.inspectTicket(token)).status).toBe("already_checked_in");
    await expect(ops.checkIn(token, superId)).rejects.toThrow("already checked in");
    await ops.revoke(publicId, superId);
    expect((await ops.inspectTicket(token)).status).toBe("revoked");
    await expect(ops.revoke(publicId, superId)).rejects.toThrow("already revoked");
    expect((await ops.inspectTicket("z".repeat(43))).status).toBe("invalid");
  });
  it("in the second half admits only first-half teams, once each, and nobody new", async () => {
    const first = await seedTeam(), missed = await seedTeam(), revoked = await seedTeam();
    await ops.checkIn(first.token, superId);
    await ops.checkIn(revoked.token, superId);
    await ops.revoke(revoked.publicId, superId);
    await ops.setCheckInHalf(2);
    try {
      expect(await ops.checkInHalf()).toBe(2);
      expect((await ops.inspectTicket(first.token)).status).toBe("valid");
      expect((await ops.inspectTicket(missed.token)).status).toBe("missed_first_half");
      await expect(ops.checkIn(missed.token, superId)).rejects.toThrow("did not check in during the first half");
      await expect(ops.checkIn(revoked.token, superId)).rejects.toThrow("revoked");
      const both = await Promise.allSettled([ops.checkIn(first.token, superId), ops.checkIn(first.token, superId)]);
      expect(both.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      expect((await ops.inspectTicket(first.token)).status).toBe("already_checked_in");
      expect((await ops.listRegistrations(first.publicId, "checked_in_2")).map((r) => r.public_registration_id)).toEqual([first.publicId]);
      expect(await ops.listRegistrations(missed.publicId, "checked_in")).toHaveLength(0);
    } finally {
      await ops.setCheckInHalf(1);
    }
  });
  it("revocation releases member identities", async () => {
    const { publicId } = await seedTeam();
    await ops.revoke(publicId, superId);
    const active = await db.execute(
      sql`SELECT count(*)::int AS n FROM participants p JOIN teams t ON t.id=p.team_id WHERE t.public_registration_id=${publicId} AND p.active`,
    );
    expect((active.rows[0] as { n: number }).n).toBe(0);
  });
});

describe("waitlist", () => {
  it("waitlists teams past the cap, still lets them check in, and promotes after a revocation", async () => {
    const active = (
      await db.execute(sql`SELECT count(*)::int AS n FROM teams WHERE status='registered'`)
    ).rows[0] as { n: number };
    const teams = [];
    for (let i = active.n; i <= ops.WAITLIST_CAP; i++) teams.push(await seedTeam());
    const last = teams.at(-1)!, firstConfirmed = teams[0];
    expect((await ops.inspectTicket(last.token)).status).toBe("waitlisted");
    // Waitlisted teams may still check in at the door; the scanner warns but allows it.
    const late = await seedTeam();
    expect((await ops.inspectTicket(late.token)).status).toBe("waitlisted");
    await ops.checkIn(late.token, superId);
    expect((await ops.inspectTicket(late.token)).status).toBe("already_checked_in");
    await ops.deleteTeam(late.publicId, superId);
    const waiting = await ops.listRegistrations("", "waitlisted");
    expect(waiting.map((r) => r.public_registration_id)).toEqual([last.publicId]);
    expect(waiting[0].members).toHaveLength(3);
    expect(waiting[0].members[0]).toMatchObject({ name: "Builder", year: 1, email: expect.stringMatching(/@kiit\.ac\.in$/) });
    expect((await ops.overview()).waitlisted).toBe(1);
    await ops.revoke(firstConfirmed.publicId, superId);
    expect((await ops.inspectTicket(last.token)).status).toBe("valid");
    expect(await ops.listRegistrations("", "waitlisted")).toHaveLength(0);
    // A superadmin admits a waitlisted team on top of the cap without bumping anyone.
    const extra = await seedTeam(), next = await seedTeam();
    await expect(ops.admit(last.publicId, superId)).rejects.toThrow("not on the waitlist");
    await ops.admit(next.publicId, superId);
    expect((await ops.inspectTicket(next.token)).status).toBe("valid");
    expect((await ops.inspectTicket(extra.token)).status).toBe("waitlisted");
    expect((await ops.inspectTicket(last.token)).status).toBe("valid");
    // Deleting removes the team and its members.
    await ops.deleteTeam(extra.publicId, superId);
    expect((await ops.inspectTicket(extra.token)).status).toBe("invalid");
    expect(await ops.teamDetail(extra.publicId, superId)).toBeUndefined();
    await expect(ops.deleteTeam(extra.publicId, superId)).rejects.toThrow("not found");
  }, 60000);
});

describe("evaluation", () => {
  it("follows the rubric's totals and classification bands", () => {
    expect([CRITERIA.length, MAX]).toEqual([18, 90]);
    expect([90, 81, 80, 72, 63, 54, 45, 44, 0].map(classify)).toEqual([
      "Exceptional", "Exceptional", "Excellent", "Excellent", "Strong", "Good", "Average", "Needs improvement", "Needs improvement",
    ]);
    expect(categoryTotals([...Array(15).fill(5), 1, 2, 3])).toEqual([15, 15, 15, 15, 15, 6]);
  });
  const submit = async () => {
    const t = await seedTeam();
    await db.execute(
      sql`UPDATE teams SET repo_url='https://github.com/a/b',live_url='https://b.example',submitted_at=clock_timestamp(),submission_no=nextval('submission_no_seq') WHERE public_registration_id=${t.publicId}`,
    );
    return ((await db.execute(sql`SELECT submission_no FROM teams WHERE public_registration_id=${t.publicId}`)).rows[0] as { submission_no: number }).submission_no;
  };
  const evaluator = async () => {
    const id = randomUUID();
    await db.execute(sql`INSERT INTO admin_users(id,username,password_hash,roles) VALUES(${id},${"ev-" + id.slice(0, 8)},'x','{evaluator}')`);
    return id;
  };
  const sheet = { scores: Array(18).fill(4), compliance: "pass" as const, notes: "" };
  // Every evaluator's unscored queue is within one of every other, and no pending work is unassigned.
  async function expectBalanced() {
    await ops.balance();
    const subs = (await ops.listSubmissions(true)).filter((s) => !s.evaluated_at);
    const sizes = (await ops.listEvaluators()).map((e) => subs.filter((s) => s.evaluator_id === e.id).length);
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
    expect(subs.filter((s) => !s.evaluator_id)).toEqual([]);
    return subs;
  }

  it("deals submissions evenly and keeps queues within one through scoring and staff changes", async () => {
    const evs = [await evaluator(), await evaluator()];
    for (let i = 0; i < 7; i++) await submit();
    await expectBalanced();
    // Randomised operations; the invariant must hold after each one.
    let seed = 7;
    const rand = (n: number) => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) % n);
    for (let step = 0; step < 40; step++) {
      const op = rand(4);
      if (op === 0) await submit();
      else if (op === 1) evs.push(await evaluator());
      else if (op === 2 && evs.length > 1) await ops.removeStaff(evs.splice(rand(evs.length), 1)[0]);
      else {
        const pending = (await ops.listSubmissions(true)).filter((s) => !s.evaluated_at && s.evaluator_id);
        if (pending.length) {
          const p = pending[rand(pending.length)];
          await ops.saveEvaluation(p.submission_no, { id: p.evaluator_id!, username: "ev", roles: ["evaluator"] }, sheet);
        }
      }
      await expectBalanced();
    }
  }, 60000);

  it("moves the fewest submissions: a settled set of queues stays put", async () => {
    const before = (await expectBalanced()).map((s) => [s.submission_no, s.evaluator_id]);
    const after = (await expectBalanced()).map((s) => [s.submission_no, s.evaluator_id]);
    expect(after).toEqual(before);
  });

  it("locks a saved score; only a superadmin can change it and the evaluator stays credited", async () => {
    const [a, b] = [await evaluator(), await evaluator()];
    const as = (id: string, roles: ("evaluator" | "admin" | "superadmin")[]) => ({ id, username: "x", roles });
    const id = await submit();
    await expectBalanced();
    await expect(ops.saveEvaluation(id, as(superId, ["superadmin"]), sheet)).rejects.toThrow("Only evaluators");
    await ops.saveEvaluation(id, as(a, ["evaluator"]), sheet); // whoever holds it, a may score it
    await expect(ops.saveEvaluation(id, as(a, ["evaluator"]), sheet)).rejects.toThrow("You already scored this project. It is locked");
    for (const who of [as(b, ["evaluator"]), as(b, ["admin", "evaluator"])])
      await expect(ops.saveEvaluation(id, who, sheet)).rejects.toThrow("scored this project first, so yours was not saved");
    await ops.saveEvaluation(id, as(superId, ["superadmin"]), { ...sheet, scores: Array(18).fill(5), notes: "Reviewed" });
    const row = (await ops.listSubmissions(true)).find((s) => s.submission_no === id)!;
    expect(row).toMatchObject({ evaluator_id: a, scores: Array(18).fill(5), compliance: "pass", eval_notes: "Reviewed" });
    const actions = (await db.execute(sql`SELECT action FROM registration_audit_events e JOIN teams t ON t.id=e.team_id WHERE t.submission_no=${id} ORDER BY e.timestamp`)).rows;
    expect(actions).toEqual([{ action: "evaluated" }, { action: "evaluation_modified" }]);
    await expect(
      db.execute(sql`UPDATE teams SET scores='{6,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0}' WHERE submission_no=${id}`),
    ).rejects.toThrow();
  });

  it("shows evaluators only submission numbers; admins see names and codes", async () => {
    const no = await submit();
    const hidden = (await ops.listSubmissions(false)).find((s) => s.submission_no === no)!;
    expect([hidden.team_name, hidden.public_registration_id]).toEqual([null, null]);
    const shown = (await ops.listSubmissions(true)).find((s) => s.submission_no === no)!;
    expect(shown.team_name).toMatch(/^Crew /);
    expect(shown.public_registration_id).toMatch(/^HL-/);
  });

  it("lets admins and superadmins opt in and out of evaluating, and no one else", async () => {
    const roles = async (id: string) =>
      ((await db.execute(sql`SELECT roles FROM admin_users WHERE id=${id}`)).rows[0] as { roles: string[] }).roles;
    await ops.setEvaluating(superId, true);
    await ops.setEvaluating(superId, true); // idempotent
    expect(await roles(superId)).toEqual(["superadmin", "evaluator"]);
    const no = await submit();
    await expectBalanced();
    expect((await ops.listEvaluators()).some((e) => e.id === superId)).toBe(true);
    await ops.setEvaluating(superId, false);
    expect(await roles(superId)).toEqual(["superadmin"]);
    // Their unscored work goes back to the others.
    const held = (await expectBalanced()).find((s) => s.submission_no === no)!;
    expect(held.evaluator_id).not.toBe(superId);
    const desk = randomUUID();
    await db.execute(sql`INSERT INTO admin_users(id,username,password_hash,roles) VALUES(${desk},${"rx-" + desk.slice(0, 8)},'x','{receptionist}')`);
    await ops.setEvaluating(desk, true);
    expect(await roles(desk)).toEqual(["receptionist"]);
  });
});

describe("server actions", () => {
  // The role check lives only in the action layer, so it is tested there.
  it("lets only superadmins admit or delete a team, and only admins opt in to evaluating", async () => {
    const team = await seedTeam();
    const admin = await ops.createStaff("plain-admin", ["admin"]);
    expect(await logIn(admin.username, admin.pin)).toBe(true);
    expect(await actions.deleteTeam(team.publicId)).toEqual({ ok: false, error: "Only a superadmin can do this." });
    expect(await actions.admitTeam(team.publicId)).toEqual({ ok: false, error: "Only a superadmin can do this." });
    expect(await actions.setCheckInHalf(2)).toEqual({ ok: false, error: "Only a superadmin can do this." });
    expect(await ops.checkInHalf()).toBe(1);
    expect((await ops.inspectTicket(team.token)).status).not.toBe("invalid");
    jar.clear();
    const desk = await ops.createStaff("desk-only", ["receptionist"]);
    expect(await logIn(desk.username, desk.pin)).toBe(true);
    expect((await actions.setEvaluating(true)).ok).toBe(false);
    jar.clear();
    expect(await logIn("boss", "111111")).toBe(true);
    expect(await actions.deleteTeam(team.publicId)).toEqual({ ok: true });
    expect((await ops.inspectTicket(team.token)).status).toBe("invalid");
  });

  it("exports every registration while the page shows at most its limit", async () => {
    const total = ((await db.execute(sql`SELECT count(*)::int AS n FROM teams`)).rows[0] as { n: number }).n;
    expect(total).toBeGreaterThan(5);
    expect(await ops.listRegistrations("", "", 5)).toHaveLength(5);
    expect(await ops.listRegistrations("", "", null)).toHaveLength(total);
  });

  it("clears expired sessions and rate-limit rows on sign-in", async () => {
    await db.execute(sql`INSERT INTO admin_sessions(token_hash,admin_id,expires_at) VALUES('old',${superId},now()-interval '1 day')`);
    await db.execute(sql`INSERT INTO rate_limits(key,count,expires_at) VALUES('old',1,now()-interval '1 day')`);
    expect(await logIn("boss", "111111")).toBe(true);
    expect((await db.execute(sql`SELECT 1 FROM admin_sessions WHERE token_hash='old'`)).rows).toHaveLength(0);
    expect((await db.execute(sql`SELECT 1 FROM rate_limits WHERE key='old'`)).rows).toHaveLength(0);
  });
});

describe("ticket links", () => {
  it("draws a team's ticket only through an unexpired signed link, with the check-in token the scanner accepts", async () => {
    const { ticketLink, configured, credential } = await import("@/lib/tickets");
    const { GET } = await import("@/app/t/[code]/route");
    delete process.env.TOKEN_SECRET;
    expect(configured()).toBe(false);
    process.env.TOKEN_SECRET = "synthetic-test-secret-at-least-thirty-two-characters";
    process.env.APPLICANTS_ORIGIN = "https://apply.example/";
    const { publicId } = await seedTeam();
    const get = (url: string) => GET(new Request(url), { params: Promise.resolve({ code: publicId }) });
    const { url } = await ticketLink(publicId, "https://admin.example");
    expect(url).toMatch(new RegExp(`^https://admin.example/t/${publicId}\\?exp=\\d{10}&sig=`));
    const png = await get(url);
    expect(png.status).toBe(200);
    expect(png.headers.get("content-type")).toBe("image/png");
    expect((await get(`${url}&format=pdf`)).headers.get("content-type")).toBe("application/pdf");
    expect((await get(url.replace(/sig=.*/, "sig=forged"))).status).toBe(403);
    const old = await ticketLink(publicId, "https://admin.example", Date.now() - 11 * 60_000);
    expect((await get(old.url)).status).toBe(403);
    // The QR printed on the ticket is the applicants verify URL, and check-in accepts it.
    const team = (await ops.ticketTeam(publicId))!;
    await db.execute(sql`UPDATE teams SET ticket_hash=${hash(credential("ticket", team.id))} WHERE id=${team.id}`);
    const sharp = (await import("sharp")).default, jsQR = (await import("jsqr")).default;
    const { data, info } = await sharp(Buffer.from(await (await get(url)).arrayBuffer())).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const qr = jsQR(new Uint8ClampedArray(data), info.width, info.height)!.data;
    expect(qr).toMatch(/^https:\/\/apply\.example\/verify\//);
    // Earlier tests fill the event, so this team may be waitlisted; "invalid" would mean the token is wrong.
    expect((await ops.inspectTicket(tokenFrom(qr)!)).registrationId).toBe(publicId);
  }, 30000);
});
