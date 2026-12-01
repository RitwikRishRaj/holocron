import { currentStaff } from "@/lib/session";
import { can } from "@/lib/roles";
import { PageHeader } from "@/components/ui/page";
export default async function Leaderboard() {
  const me = await currentStaff();
  if (!me || !can(me.roles, "/leaderboard")) return null;
  return (
    <>
      <PageHeader title="Leaderboard" description="Team rankings appear here once evaluation scores are in." />
      <div className="grid min-h-[240px] place-items-center rounded-[16px] border border-dashed border-[color:var(--bjork-border-strong)] text-[13px] text-[color:var(--bjork-text-muted)]">
        No scores yet.
      </div>
    </>
  );
}
