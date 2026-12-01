import { PGlite } from "@electric-sql/pglite";
import { beforeAll, afterAll, describe, it, expect } from "vitest";
import { readdir, readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
let db: PGlite;
beforeAll(async () => {
  db = new PGlite();
  for (const file of (await readdir("migrations")).sort())
    await db.exec(await readFile(`migrations/${file}`, "utf8"));
}, 30000);
afterAll(async () => {
  await db.close();
});
async function createTeam(name: string, rollPrefix: string, count = 3) {
  const id = randomUUID();
  await db.transaction(async (tx) => {
    await tx.query(
      "INSERT INTO teams(id,public_registration_id,normalized_team_name,team_name,access_hash,idempotency_hash,request_hash,terms_version,privacy_version,declarations,ticket_hash) VALUES($1,$2,$3,$3,$4,$5,$6,'v','v','{}',$7)",
      [id, randomUUID(), name, "hash", randomUUID(), "request", randomUUID()],
    );
    for (let i = 0; i < count; i++)
      await tx.query(
        "INSERT INTO participants(id,team_id,team_name,position,full_name,roll_number,email,phone,academic_year,branch,is_team_leader) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)",
        [
          randomUUID(),
          id,
          name,
          i,
          "Builder",
          rollPrefix + i,
          rollPrefix + i + "@kiit.ac.in",
          "9876543210",
          1,
          "CSE",
          i === 0,
        ],
      );
  });
  return id;
}
describe("actual migration on PostgreSQL WASM engine (not network concurrency)", () => {
  it("commits exactly three members", async () => {
    const id = await createTeam("valid", "V");
    const r = await db.query<{ count: number }>(
      "SELECT count(*)::int AS count FROM participants WHERE team_id=$1",
      [id],
    );
    expect(r.rows[0].count).toBe(3);
  });
  it("rolls back incomplete rosters at commit", async () => {
    await expect(createTeam("incomplete", "I", 2)).rejects.toThrow(
      "exactly three",
    );
    const r = await db.query(
      "SELECT id FROM teams WHERE normalized_team_name=$1",
      ["incomplete"],
    );
    expect(r.rows).toHaveLength(0);
  });
  it("enforces active name, roll and email uniqueness", async () => {
    await expect(createTeam("valid", "N")).rejects.toThrow();
    await expect(createTeam("another", "V")).rejects.toThrow();
  });
  it("prevents deleting one participant from a committed roster", async () => {
    await expect(
      db.query("DELETE FROM participants WHERE roll_number='V0'"),
    ).rejects.toThrow("exactly three");
  });
  it("releases active identity constraints after transactional revocation", async () => {
    await db.transaction(async (tx) => {
      await tx.query(
        "UPDATE teams SET status='revoked' WHERE normalized_team_name='valid'",
      );
      await tx.query(
        "UPDATE participants SET active=false WHERE roll_number IN ('V0','V1','V2')",
      );
    });
    await expect(createTeam("valid", "V")).resolves.toBeTypeOf("string");
  });
  it("rejects year four in database even without schema validation", async () => {
    await expect(
      db.query("UPDATE participants SET academic_year=4 WHERE active"),
    ).rejects.toThrow();
  });
  it("keeps the member team name equal to the team's name", async () => {
    const team = await createTeam("named", "T");
    await expect(
      db.query("UPDATE participants SET team_name='other' WHERE team_id=$1", [team]),
    ).rejects.toThrow();
  });
});

it("prevents moving a full roster away and leaving an existing team empty", async () => {
  const source = await createTeam("source", "M");
  const target = randomUUID();
  await expect(
    db.transaction(async (tx) => {
      await tx.query(
        "INSERT INTO teams(id,public_registration_id,normalized_team_name,team_name,access_hash,idempotency_hash,request_hash,terms_version,privacy_version,declarations,ticket_hash) VALUES($1,$2,$3,$3,$4,$5,$6,'v','v','{}',$7)",
        [target, randomUUID(), "target", "hash", randomUUID(), "request", randomUUID()],
      );
      await tx.query("UPDATE participants SET team_id=$1,team_name='target' WHERE team_id=$2", [
        target,
        source,
      ]);
    }),
  ).rejects.toThrow("exactly three");
});

it("004 folds legacy consent, ticket and check-in into teams, keeping issued QR codes valid", async () => {
  const old = new PGlite();
  const files = (await readdir("migrations")).sort();
  for (const file of files.slice(0, 3))
    await old.exec(await readFile(`migrations/${file}`, "utf8"));
  const team = randomUUID(), ticket = randomUUID(), staff = randomUUID();
  await old.exec(`BEGIN;
    INSERT INTO teams(id,public_registration_id,normalized_team_name,team_name,access_hash,idempotency_hash,request_hash) VALUES('${team}','HL-1','crew','Crew','a','i','r');
    ${[0, 1, 2].map((i) => `INSERT INTO participants(id,team_id,position,full_name,roll_number,email,phone,academic_year,branch,is_team_leader) VALUES('${randomUUID()}','${team}',${i},'B','R${i}','r${i}@kiit.ac.in','9876543210',1,'CSE',${i === 0});`).join("")}
    INSERT INTO registration_consents(id,team_id,terms_version,privacy_version,declarations) VALUES('${randomUUID()}','${team}','t1','p1','{"terms":true}');
    INSERT INTO tickets(id,team_id,verification_token_hash) VALUES('${ticket}','${team}','qrhash');
    INSERT INTO admin_users(id,username,password_hash,roles) VALUES('${staff}','s','x','{receptionist}');
    INSERT INTO check_ins(id,ticket_id,checked_in_by) VALUES('${randomUUID()}','${ticket}','${staff}');
    INSERT INTO registration_audit_events(id,team_id,action,actor_type) VALUES('${randomUUID()}','${team}','registration_created','team');
    COMMIT;`);
  await old.exec(await readFile(`migrations/${files[3]}`, "utf8"));
  const t = (await old.query<Record<string, unknown>>("SELECT * FROM teams")).rows[0];
  expect(t).toMatchObject({ id: ticket, status: "registered", ticket_hash: "qrhash", terms_version: "t1", checked_in_by: staff });
  expect(t.checked_in_at).toBeTruthy();
  const names = await old.query("SELECT DISTINCT team_id,team_name FROM participants");
  expect(names.rows).toEqual([{ team_id: ticket, team_name: "Crew" }]);
  expect((await old.query("SELECT team_id FROM registration_audit_events")).rows).toEqual([{ team_id: ticket }]);
  expect((await old.query("SELECT to_regclass('tickets') AS t")).rows).toEqual([{ t: null }]);
  await old.close();
});

it("team_standing waitlists teams past the first 100 active ones and promotes after a revocation", async () => {
  const active = (await db.query<{ n: number }>("SELECT count(*)::int AS n FROM teams WHERE status='registered'")).rows[0].n;
  const ids: string[] = [];
  for (let i = active; i <= 100; i++) ids.push(await createTeam(`cap${i}`, `W${i}x`));
  const waitlisted = async () =>
    (await db.query<{ id: string }>("SELECT id FROM team_standing WHERE waitlisted")).rows.map((r) => r.id);
  expect(await waitlisted()).toEqual([ids.at(-1)]);
  await db.query("UPDATE teams SET status='revoked' WHERE id=$1", [ids[0]]);
  expect(await waitlisted()).toEqual([]);
}, 60000);
