import { currentStaff } from "@/lib/session";
import { can } from "@/lib/roles";
import { PageHeader } from "@/components/ui/page";
import { Scanner } from "./Scanner";
export default async function CheckInPage() {
  const me = await currentStaff();
  if (!me || !can(me.roles, "/check-in")) return null;
  return (
    <>
      <PageHeader title="Check-in" description="Scan a team ticket, confirm the team, then admit them." />
      <Scanner />
    </>
  );
}
