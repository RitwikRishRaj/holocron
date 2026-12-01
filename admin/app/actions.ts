"use server";
import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { z } from "zod";
import { logIn, logOut, requirePage } from "@/lib/session";
import * as ops from "@/lib/ops";
import { ROLES, USERNAME, tokenFrom } from "@/lib/roles";

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };
// Show refusals as-is; hide unexpected failures (and their details) behind one message.
async function attempt<T extends object>(run: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, ...(await run()) };
  } catch (e) {
    if (e instanceof ops.Refused || e instanceof z.ZodError)
      return { ok: false, error: e instanceof ops.Refused ? e.message : "Check the supplied fields." };
    console.error("Admin action failed", { type: e instanceof Error ? e.name : "Unknown" });
    return { ok: false, error: "The service could not complete this request." };
  }
}

const roles = z.array(z.enum(ROLES)).min(1, "Pick at least one role.");
const id = z.uuid();
const token = z.string().max(500).transform(tokenFrom).pipe(z.string());

export async function login(username: string, pin: string) {
  return attempt(async () => {
    const data = z
      .object({ username: z.string().trim().toLowerCase().min(1).max(40), pin: z.string().regex(/^\d{6}$/) })
      .parse({ username, pin });
    if (!(await logIn(data.username, data.pin))) throw new ops.Refused("Wrong username or PIN.");
    return {};
  });
}

export async function logout() {
  await logOut();
  redirect("/login");
}

export async function createStaff(username: string, roleList: string[]) {
  return attempt(async () => {
    await requirePage("/staff");
    const name = z.string().trim().toLowerCase().regex(USERNAME).parse(username);
    const created = await ops.createStaff(name, roles.parse(roleList));
    refresh();
    return created;
  });
}

export async function setRoles(staffId: string, roleList: string[]) {
  return attempt(async () => {
    await requirePage("/staff");
    await ops.setRoles(id.parse(staffId), roles.parse(roleList));
    refresh();
    return {};
  });
}

export async function removeStaff(staffId: string) {
  return attempt(async () => {
    await requirePage("/staff");
    await ops.removeStaff(id.parse(staffId));
    refresh();
    return {};
  });
}

export async function revokeTeam(publicId: string) {
  return attempt(async () => {
    const me = await requirePage("/registrations");
    await ops.revoke(z.string().regex(/^HL-[0-9A-F]{12}$/).parse(publicId), me.id);
    refresh();
    return {};
  });
}

export async function inspectTicket(scanned: string) {
  return attempt(async () => {
    await requirePage("/check-in");
    const t = token.parse(scanned);
    return { token: t, ...(await ops.inspectTicket(t)) };
  });
}

export async function checkIn(scanned: string) {
  return attempt(async () => {
    const me = await requirePage("/check-in");
    await ops.checkIn(token.parse(scanned), me.id);
    return {};
  });
}
