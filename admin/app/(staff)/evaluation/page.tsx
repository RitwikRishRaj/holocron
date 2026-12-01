import { currentStaff } from "@/lib/session";
import { can } from "@/lib/roles";
import { PageHeader } from "@/components/ui/page";
export default async function Evaluation() {
  const me = await currentStaff();
  if (!me || !can(me.roles, "/evaluation")) return null;
  return (
    <>
      <PageHeader title="Evaluation" description="Scoring opens closer to the event." />
      <div className="grid min-h-[240px] place-items-center rounded-[16px] border border-dashed border-[color:var(--bjork-border-strong)] text-[13px] text-[color:var(--bjork-text-muted)]">
        Nothing to evaluate yet.
      </div>
    </>
  );
}
