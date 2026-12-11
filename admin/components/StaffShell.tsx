"use client";
import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import {
  ClipboardCheck,
  LayoutDashboard,
  ScanLine,
  ShieldCheck,
  Ticket,
  Trophy,
  UsersRound,
} from "lucide-react";
import { AppDashboardShell, type DashboardNavGroup } from "@/components/ui/app-dashboard-shell";
import type { Page } from "@/lib/roles";

const MAIN = [
  { id: "/", label: "Overview", icon: LayoutDashboard },
  { id: "/registrations", label: "Registrations", icon: UsersRound },
  { id: "/check-in", label: "Check-in", icon: ScanLine },
  { id: "/evaluation", label: "Evaluation", icon: ClipboardCheck },
  { id: "/leaderboard", label: "Leaderboard", icon: Trophy },
];
const ADMIN = [
  { id: "/staff", label: "Staff", icon: ShieldCheck },
  { id: "/tickets", label: "Tickets", icon: Ticket },
];

/** The dashboard shell with navigation limited to the pages this account's roles can open. */
export function StaffShell({
  pages,
  user,
  account,
  children,
}: {
  pages: Page[];
  user: { name: string; email: string };
  account: ReactNode;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const allowed = <T extends { id: string }>(items: T[]) =>
    items
      .filter((i) => pages.includes(i.id as Page))
      .map((i) => ({ ...i, href: i.id }));
  const nav: DashboardNavGroup[] = [{ items: allowed(MAIN) }];
  if (allowed(ADMIN).length) nav.push({ label: "Administration", items: allowed(ADMIN) });
  // Longest matching prefix, so /registrations/... still highlights Registrations.
  const active =
    pages
      .filter((p) => (p === "/" ? pathname === "/" : pathname.startsWith(p)))
      .sort((a, b) => b.length - a.length)[0] ?? "/";
  return (
    <div className="h-dvh w-full">
      <AppDashboardShell
        workspace={{ name: "HOL0CRON", plan: "Control room" }}
        user={user}
        nav={nav}
        active={active}
        account={account}
        theme="dark"
      >
        {children}
      </AppDashboardShell>
    </div>
  );
}
