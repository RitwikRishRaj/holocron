import { createHmac, timingSafeEqual } from "node:crypto";
import QRCode from "qrcode";

export const LINK_MINUTES = 10;
export type TicketTeam = {
  id: string;
  public_registration_id: string;
  team_name: string;
  status: string;
  waitlisted: boolean;
  checked_in_at: string | null;
  members: { full_name: string; is_team_leader: boolean }[];
};

const secret = () => {
  const s = process.env.TOKEN_SECRET;
  return s && s.length >= 32 ? s : null;
};
export const applicantsOrigin = () => process.env.APPLICANTS_ORIGIN?.replace(/\/$/, "") || null;
export const configured = () => Boolean(secret() && applicantsOrigin());

// Same HMAC as applicants/lib/security.ts, so the ticket's check-in QR matches teams.ticket_hash.
export function credential(purpose: string, id: string) {
  const s = secret();
  if (!s) throw new Error("TOKEN_SECRET is not configured");
  return createHmac("sha256", s).update(`${purpose}:${id}`).digest("base64url");
}

// A 10-minute link to /t/<code> on this admin app; anyone holding it can download that one ticket.
export async function ticketLink(code: string, origin: string, now = Date.now()) {
  const exp = Math.floor(now / 1000) + LINK_MINUTES * 60;
  const url = `${origin}/t/${code}?exp=${exp}&sig=${credential("download", `${code}:${exp}`)}`;
  const qr = await QRCode.toString(url, { type: "svg", margin: 2, errorCorrectionLevel: "M" });
  return { url, qr, expires: new Date(exp * 1000) };
}

export function linkValid(code: string, exp: string, sig: string, now = Date.now()) {
  if (!secret() || !/^\d{10}$/.test(exp) || Number(exp) * 1000 < now) return false;
  const expected = Buffer.from(credential("download", `${code}:${exp}`)),
    given = Buffer.from(sig);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
