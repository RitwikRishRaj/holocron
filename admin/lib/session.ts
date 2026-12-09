import { cookies, headers } from "next/headers";
import { db, rows, sql } from "./db";
import { hash, passwordMatches, randomToken } from "./crypto";
import { can, type Page, type Staff } from "./roles";
import { Refused } from "./ops";

const COOKIE = "holo_staff";
const HOURS = 12;

export async function currentStaff() {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return;
  return (
    await rows<Staff>(
      sql`SELECT u.id,u.username,u.roles FROM admin_sessions s JOIN admin_users u ON u.id=s.admin_id WHERE s.token_hash=${hash(token)} AND s.expires_at>now() AND u.active`,
    )
  )[0];
}

// Every server action calls this: actions are reachable by direct POST, not only through the UI.
export async function requirePage(page: Page) {
  const me = await currentStaff();
  if (!me || !can(me.roles, page)) throw new Refused("Not allowed.");
  return me;
}

async function throttle(scope: string, limit: number) {
  const key = hash(scope);
  const [{ count }] = await rows<{ count: number }>(
    sql`INSERT INTO rate_limits(key,count,expires_at) VALUES(${key},1,now()+interval '15 minutes') ON CONFLICT(key) DO UPDATE SET count=CASE WHEN rate_limits.expires_at<now() THEN 1 ELSE rate_limits.count+1 END,expires_at=CASE WHEN rate_limits.expires_at<now() THEN now()+interval '15 minutes' ELSE rate_limits.expires_at END RETURNING count`,
  );
  if (count > limit)
    throw new Refused("Too many attempts. Try again in 15 minutes.");
}

// A 6-digit PIN has only 1,000,000 values, so attempts are capped per IP and per account.
export async function logIn(username: string, pin: string) {
  const ip =
    process.env.TRUST_PROXY === "true"
      ? (await headers()).get("x-forwarded-for")?.split(",")[0].trim() ||
        "unknown"
      : "local";
  // Generous per IP: a whole venue shares one Wi-Fi address; the per-account cap below is what protects each PIN.
  await throttle(`staff-login-ip:${ip}`, 100);
  await throttle(`staff-login-user:${username}`, 8);
  const user = (
    await rows<{ id: string; password_hash: string }>(
      sql`SELECT id,password_hash FROM admin_users WHERE username=${username} AND active`,
    )
  )[0];
  // Hash against a dummy digest when the user is unknown so timing does not reveal usernames.
  const matched = passwordMatches(
    pin,
    user?.password_hash ||
      "00000000000000000000000000000000:" + "0".repeat(128),
  );
  if (!user || !matched) return false;
  const token = randomToken();
  // Housekeeping on each sign-in, so expired rows do not pile up across events.
  await db.execute(sql`DELETE FROM admin_sessions WHERE expires_at<now()`);
  await db.execute(sql`DELETE FROM rate_limits WHERE expires_at<now()`);
  await db.execute(
    sql`INSERT INTO admin_sessions(token_hash,admin_id,expires_at) VALUES(${hash(token)},${user.id},now()+make_interval(hours=>${HOURS}))`,
  );
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: HOURS * 3600,
  });
  return true;
}

export async function logOut() {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (token)
    await db.execute(
      sql`DELETE FROM admin_sessions WHERE token_hash=${hash(token)}`,
    );
  store.delete(COOKIE);
}
