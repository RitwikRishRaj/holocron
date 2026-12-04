// Creates a superadmin, or makes an existing account a superadmin, with a fresh PIN.
// Rerun to reset a lost PIN. Usage: npm run superadmin -- <username>
import { Pool } from "pg";
import { randomUUID } from "node:crypto";
import { newPin, passwordHash } from "../lib/crypto";
import { USERNAME } from "../lib/roles";
const username = process.argv[2]?.trim().toLowerCase();
if (!username || !USERNAME.test(username))
  throw new Error("Usage: npm run superadmin -- <username: 3-40 of a-z 0-9 ->");
const pin = newPin();
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const client = await pool.connect();
try {
  await client.query("BEGIN");
  const { rows } = await client.query(
    `INSERT INTO admin_users(id,username,password_hash,roles) VALUES($1,$2,$3,'{superadmin}')
     ON CONFLICT(username) DO UPDATE SET password_hash=EXCLUDED.password_hash,roles='{superadmin}',active=true
     RETURNING id,(xmax<>0) AS existed`,
    [randomUUID(), username, passwordHash(pin)],
  );
  // A new PIN ends the account's old sessions.
  await client.query("DELETE FROM admin_sessions WHERE admin_id=$1", [rows[0].id]);
  await client.query("COMMIT");
  console.log(`Superadmin ${rows[0].existed ? "updated" : "created"}: ${username} / PIN ${pin}`);
} catch (e) {
  await client.query("ROLLBACK");
  throw e;
} finally {
  client.release();
  await pool.end();
}
