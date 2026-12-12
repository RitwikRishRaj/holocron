import { currentStaff } from "@/lib/session";
import { can } from "@/lib/roles";
import { checkInHalf } from "@/lib/ops";
import { Badge, PageHeader } from "@/components/ui/page";
import { Scanner } from "./Scanner";
import { HalfSwitch } from "./HalfSwitch";
export default async function CheckInPage() {
  const me = await currentStaff();
  if (!me || !can(me.roles, "/check-in")) return null;
  const half = await checkInHalf();
  return (
    <>
      <PageHeader
        title="Check-in"
        description={
          half === 2
            ? "Second half: only teams that checked in during the first half can check in. Scan, confirm the team, then admit them."
            : "First half. Scan a team ticket, confirm the team, then admit them."
        }
      >
        {me.roles.includes("superadmin") ? <HalfSwitch half={half} /> : <Badge tone="info">{half === 1 ? "First half" : "Second half"}</Badge>}
      </PageHeader>
      <Scanner />
    </>
  );
}
