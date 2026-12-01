// Creates the single superadmin, or resets its username and PIN when it exists.
// Usage: npm run superadmin -- <username>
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
  const reset = await client.query(
    "UPDATE admin_users SET username=$1,password_hash=$2,active=true WHERE 'superadmin'=ANY(roles) RETURNING id",
    [username, passwordHash(pin)],
  );
  if (reset.rowCount)
    await client.query("DELETE FROM admin_sessions WHERE admin_id=$1", [
      reset.rows[0].id,
    ]);
  else
    await client.query(
      "INSERT INTO admin_users(id,username,password_hash,roles) VALUES($1,$2,$3,'{superadmin}')",
      [randomUUID(), username, passwordHash(pin)],
    );
  await client.query("COMMIT");
  console.log(`Superadmin ${reset.rowCount ? "reset" : "created"}: ${username} / PIN ${pin}`);
} catch (e) {
  await client.query("ROLLBACK");
  throw e;
} finally {
  client.release();
  await pool.end();
}
