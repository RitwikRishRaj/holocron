// Roles an admin may hand out; "superadmin" exists only via scripts/superadmin.ts.
// Usernames are stored lowercase; login lowercases what is typed.
export const USERNAME = /^[a-z0-9-]{3,40}$/;
export const ROLES = ["admin", "evaluator", "receptionist"] as const;
export type Role = "superadmin" | (typeof ROLES)[number];
export type Staff = { id: string; username: string; roles: Role[] };

// Who may open each page besides admins; every other page renders blank for them.
export const PAGES = {
  "/": ["evaluator", "receptionist"],
  "/evaluation": ["evaluator"],
  "/leaderboard": ["evaluator"],
  "/check-in": ["receptionist"],
  "/registrations": [],
  "/staff": [],
  "/tickets": [],
} as const satisfies Record<string, readonly Role[]>;
export type Page = keyof typeof PAGES;

export const isAdmin = (roles: readonly Role[]) =>
  roles.includes("superadmin") || roles.includes("admin");
// Handing out ticket links is superadmin only, so admins do not get these pages.
const SUPERADMIN_ONLY: readonly Page[] = ["/tickets"];
export const can = (roles: readonly Role[], page: Page) =>
  SUPERADMIN_ONLY.includes(page) ? roles.includes("superadmin") :
  isAdmin(roles) ||
  (PAGES[page] as readonly Role[]).some((r) => roles.includes(r));

// Ticket QR codes encode `${origin}/verify/<43-char token>`; accept that URL or a bare token.
export function tokenFrom(text: string) {
  const match = text.trim().match(/(?:\/verify\/)?([\w-]{43})\/?(?:[?#].*)?$/);
  return match?.[1] ?? null;
}
