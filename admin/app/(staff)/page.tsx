import { currentStaff } from "@/lib/session";
import { can } from "@/lib/roles";
import { overview } from "@/lib/ops";
import { Overview } from "./Overview";

// Aggregate counts only (no names or contacts), so every staff role may see it.
export default async function Home() {
  const me = await currentStaff();
  if (!me || !can(me.roles, "/")) return null;
  return <Overview {...await overview()} />;
}
