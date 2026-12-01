import { redirect } from "next/navigation";
import { LogOut } from "lucide-react";
import { currentStaff } from "@/lib/session";
import { PAGES, can, type Page } from "@/lib/roles";
import { StaffShell } from "@/components/StaffShell";
import { logout } from "../actions";

export default async function StaffLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const me = await currentStaff();
  if (!me) redirect("/login");
  const pages = (Object.keys(PAGES) as Page[]).filter((p) => can(me.roles, p));
  return (
    <StaffShell
      pages={pages}
      user={{ name: me.username, email: me.roles.join(" + ") }}
      account={
        <form action={logout}>
          <button
            aria-label="Sign out"
            title="Sign out"
            className="inline-grid size-7 cursor-pointer place-items-center rounded-[9px] text-[color:var(--bjork-text-muted)] transition-colors hover:bg-[var(--bjork-surface-hover)] hover:text-[color:var(--bjork-text)] focus-visible:outline-2 focus-visible:outline-[color:var(--bjork-accent)]"
          >
            <LogOut aria-hidden="true" className="size-[15px]" />
          </button>
        </form>
      }
    >
      {children}
    </StaffShell>
  );
}
