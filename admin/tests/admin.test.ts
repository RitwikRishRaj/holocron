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
import { currentStaff, logIn, logOut } from "../lib/session";
import { hash, passwordHash, passwordMatches } from "../lib/crypto";
import { can, tokenFrom } from "../lib/roles";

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
  it("never changes or removes the superadmin, and allows only one", async () => {
    await expect(ops.setRoles(superId, ["receptionist"])).rejects.toBeInstanceOf(ops.Refused);
    await expect(ops.removeStaff(superId)).rejects.toBeInstanceOf(ops.Refused);
    await expect(
      db.execute(sql`INSERT INTO admin_users(id,username,password_hash,roles) VALUES(${randomUUID()},'boss2','x','{superadmin}')`),
    ).rejects.toThrow();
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
    await ops.removeStaff(me.id);
    expect(await currentStaff()).toBeUndefined();
    expect(await logIn(username, pin)).toBe(false);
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
  it("waitlists teams past the cap, refuses them at check-in and promotes after a revocation", async () => {
    const active = (
      await db.execute(sql`SELECT count(*)::int AS n FROM teams WHERE status='registered'`)
    ).rows[0] as { n: number };
    const teams = [];
    for (let i = active.n; i <= ops.WAITLIST_CAP; i++) teams.push(await seedTeam());
    const last = teams.at(-1)!, firstConfirmed = teams[0];
    expect((await ops.inspectTicket(last.token)).status).toBe("waitlisted");
    await expect(ops.checkIn(last.token, superId)).rejects.toThrow("waitlist");
    const waiting = await ops.listRegistrations("", "waitlisted");
    expect(waiting.map((r) => r.public_registration_id)).toEqual([last.publicId]);
    expect(waiting[0].members).toHaveLength(3);
    expect((await ops.overview()).waitlisted).toBe(1);
    await ops.revoke(firstConfirmed.publicId, superId);
    expect((await ops.inspectTicket(last.token)).status).toBe("valid");
    expect(await ops.listRegistrations("", "waitlisted")).toHaveLength(0);
  }, 60000);
});
