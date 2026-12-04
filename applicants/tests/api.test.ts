import { beforeAll, beforeEach, afterAll, it, expect, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
const jar = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (key: string) => (jar.has(key) ? { value: jar.get(key) } : undefined),
    set: (key: string, value: string) => jar.set(key, value),
  }),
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
    rows: async (query: Parameters<typeof db.execute>[0]) =>
      (await db.execute(query)).rows,
  };
});
import { GET, POST } from "../app/api/[...path]/route";
import { db, sql } from "../lib/db";
import { credential } from "../lib/security";
const origin = "https://test.example";
const makeInput = () => {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 10);
  return {
    teamName: `Crew ${suffix}`,
    members: [0, 1, 2].map((i) => ({
      fullName: "Test Builder",
      rollNumber: suffix + i,
      email: `${suffix}${i}@kiit.ac.in`,
      phone: "9876543210",
      academicYear: i + 1,
      branch: "CSE",
    })),
    consents: {
      undergraduate: true,
      years: true,
      teamSize: true,
      accuracy: true,
      terms: true,
      privacy: true,
    },
    website: "",
  };
};
async function call(
  path: string,
  data?: unknown,
  headers: Record<string, string> = {},
) {
  const request = new Request(`${origin}/api/${path}`, {
    method: data === undefined ? "GET" : "POST",
    headers: { Origin: origin, "Content-Type": "application/json", ...headers },
    ...(data === undefined ? {} : { body: JSON.stringify(data) }),
  });
  return (data === undefined ? GET : POST)(request, {
    params: Promise.resolve({ path: path.split("?")[0].split("/") }),
  });
}
const key = () => randomUUID() + randomUUID();
beforeAll(async () => {
  process.env.APP_ORIGIN = origin;
  process.env.TOKEN_SECRET =
    "synthetic-test-secret-at-least-thirty-two-characters";
  process.env.REGISTRATION_OPEN = "true";
  process.env.POLICY_APPROVED = "true";
  process.env.KIIT_EMAIL_DOMAINS = "kiit.ac.in";
  const { engine } = (await import("../lib/db")) as unknown as {
    engine: { exec: (s: string) => Promise<unknown> };
  };
  for (const file of (await readdir("migrations")).sort())
    await engine.exec(await readFile(`migrations/${file}`, "utf8"));
}, 30000);
beforeEach(async () => {
  jar.clear();
  await db.execute(sql`DELETE FROM rate_limits`);
});
afterAll(async () => {
  const { engine } = (await import("../lib/db")) as unknown as {
    engine: { close: () => Promise<void> };
  };
  await engine.close();
});
async function register() {
  const input = makeInput(),
    k = key();
  const response = await call("registrations", input, { "Idempotency-Key": k });
  expect(response.status).toBe(201);
  return { input, key: k, ...(await response.json()) };
}
it("commits registration, retrieves persisted roster, and replays original identity", async () => {
  const r = await register();
  const replay = await call("registrations", r.input, {
    "Idempotency-Key": r.key,
  });
  expect((await replay.json()).id).toBe(r.id);
  const data = await (await call(`registrations/${r.id}`)).json();
  expect(data.members).toHaveLength(3);
  expect(data.status).toBe("registered");
  expect(data.members[0].is_team_leader).toBe(true);
});
it("denies unauthorized details and recovers only with secret possession", async () => {
  const r = await register();
  jar.clear();
  expect((await call(`registrations/${r.id}`)).status).toBe(404);
  expect((await call(`registrations/${r.id}/ticket`)).status).toBe(404);
  expect((await call("registrations/recover", { key: key() })).status).toBe(
    404,
  );
  expect((await call("registrations/recover", { key: r.key })).status).toBe(
    200,
  );
  expect((await call(`registrations/${r.id}`)).status).toBe(200);
});
it("rejects active participant collision and changed idempotent payload", async () => {
  const r = await register();
  expect(
    (
      await call(
        "registrations",
        { ...r.input, teamName: "Different Name" },
        { "Idempotency-Key": key() },
      )
    ).status,
  ).toBe(409);
  expect(
    (
      await call(
        "registrations",
        { ...r.input, teamName: "Changed Name" },
        { "Idempotency-Key": r.key },
      )
    ).status,
  ).toBe(409);
});
it("enforces origin, eligibility, email domains, and closed registration", async () => {
  expect(
    (
      await call("registrations", makeInput(), {
        Origin: "https://evil.test",
        "Idempotency-Key": key(),
      })
    ).status,
  ).toBe(403);
  const input = makeInput();
  input.members[0].email = "outsider@example.org";
  expect(
    (await call("registrations", input, { "Idempotency-Key": key() })).status,
  ).toBe(422);
  process.env.REGISTRATION_OPEN = "false";
  try {
    expect(
      (await call("registrations", makeInput(), { "Idempotency-Key": key() }))
        .status,
    ).toBe(503);
  } finally {
    process.env.REGISTRATION_OPEN = "true";
  }
});
// Organizer review and check-in now live in the admin app; set those states directly here.
it("reports valid, already-checked-in, revoked, and invalid ticket states", async () => {
  const r = await register();
  const data = await (await call(`registrations/${r.id}`)).json();
  const token = credential("ticket", data.id);
  const verify = async () =>
    await (await call(`tickets/verify/${token}`)).json();
  expect(await verify()).toEqual({
    status: "valid",
    registrationId: r.id,
    teamName: r.input.teamName,
  });
  const staff = randomUUID();
  await db.execute(
    sql`INSERT INTO admin_users(id,username,password_hash,roles) VALUES(${staff},${staff},'fixture','{receptionist}')`,
  );
  await db.execute(
    sql`UPDATE teams SET checked_in_at=now(),checked_in_by=${staff} WHERE id=${data.id}`,
  );
  expect((await verify()).status).toBe("already_checked_in");
  await db.execute(sql`UPDATE teams SET status='revoked' WHERE id=${data.id}`);
  expect((await verify()).status).toBe("revoked");
  expect((await (await call("tickets/verify/invalid")).json()).status).toBe(
    "invalid",
  );
});
it("checks the team code before taking a submission, validates links and locks after scoring", async () => {
  const r = await register();
  const links = { code: r.id, repoUrl: "https://github.com/crew/holo.git/", liveUrl: "https://holo.example.app" };
  expect((await call("submissions/check", { code: r.id })).status).toBe(403); // closed by default
  process.env.SUBMISSIONS_OPEN = "true";
  try {
    expect((await call("submissions/check", { code: "HL-000000000000" })).status).toBe(404);
    const check = await call("submissions/check", { code: r.id.toLowerCase() });
    expect(await check.json()).toEqual({ teamName: r.input.teamName, submittedAt: null });
    const bad = await call("submissions", { ...links, repoUrl: "https://gitlab.com/crew/holo" });
    expect(bad.status).toBe(422);
    expect((await bad.json()).error.message).toContain("GitHub repository");
    expect((await call("submissions", { ...links, liveUrl: "javascript:alert(1)" })).status).toBe(422);
    const number = async () =>
      ((await db.execute(sql`SELECT submission_no FROM teams WHERE public_registration_id=${r.id}`)).rows[0] as { submission_no: number | null }).submission_no;
    expect(await number()).toBeNull();
    const first = await (await call("submissions", links)).json();
    expect(first.updated).toBe(false);
    const assigned = await number();
    expect(assigned).toBeGreaterThan(0);
    const again = await (await call("submissions", links)).json();
    expect(again.updated).toBe(true);
    expect(await number()).toBe(assigned); // the anonymous number never changes
    const [row] = (await db.execute(sql`SELECT repo_url,live_url FROM teams WHERE public_registration_id=${r.id}`)).rows;
    expect(row).toEqual({ repo_url: "https://github.com/crew/holo", live_url: "https://holo.example.app" });
    await db.execute(
      sql`UPDATE teams SET scores=${sql.param(Array(18).fill(3))}::smallint[],evaluated_at=now() WHERE public_registration_id=${r.id}`,
    );
    expect((await call("submissions", links)).status).toBe(409);
    await db.execute(sql`UPDATE teams SET status='revoked' WHERE public_registration_id=${r.id}`);
    expect((await call("submissions/check", { code: r.id })).status).toBe(403);
  } finally {
    delete process.env.SUBMISSIONS_OPEN;
  }
});
