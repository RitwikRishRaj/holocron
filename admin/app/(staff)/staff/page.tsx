import { currentStaff } from "@/lib/session";
import { can } from "@/lib/roles";
import { listStaff } from "@/lib/ops";
import { PageHeader } from "@/components/ui/page";
import { StaffManager } from "./StaffManager";
export default async function StaffPage() {
  const me = await currentStaff();
  if (!me || !can(me.roles, "/staff")) return null;
  return (
    <>
      <PageHeader
        title="Staff"
        description="Create accounts, combine roles and remove access. A new account's PIN is shown once."
      />
      <StaffManager staff={await listStaff()} />
    </>
  );
}
