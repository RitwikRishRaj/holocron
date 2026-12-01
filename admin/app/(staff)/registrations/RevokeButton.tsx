"use client";
import { useState } from "react";
import { Ban } from "lucide-react";
import { BlockButton } from "@/components/ui/app-dashboard-shell-utils/app-block-kit";
import { revokeTeam } from "../../actions";
export function RevokeButton({ id }: { id: string }) {
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  async function revoke() {
    if (!confirm("Revoke this team? This cannot be undone and releases their names and emails.")) return;
    setBusy(true);
    const r = await revokeTeam(id);
    setBusy(false);
    setMessage(r.ok ? "Revoked." : r.error);
  }
  return (
    <div className="flex items-center gap-3">
      <BlockButton variant="danger" size="sm" disabled={busy} onClick={revoke}>
        <Ban aria-hidden="true" />
        Revoke team
      </BlockButton>
      <span role="status" className="text-[13px] text-[color:var(--bjork-text-muted)]">
        {message}
      </span>
    </div>
  );
}
