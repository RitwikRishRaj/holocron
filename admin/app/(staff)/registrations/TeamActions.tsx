"use client";
import { useState } from "react";
import { Ban, CircleCheck, Trash2 } from "lucide-react";
import { BlockButton } from "@/components/ui/app-dashboard-shell-utils/app-block-kit";
import { admitTeam, deleteTeam, revokeTeam } from "../../actions";

const ACTIONS = {
  admit: {
    run: admitTeam,
    label: "Admit from waitlist",
    icon: CircleCheck,
    variant: "primary",
    ask: "Admit this team? It takes one of the places above the automatic 100.",
    done: "Admitted.",
  },
  revoke: {
    run: revokeTeam,
    label: "Revoke team",
    icon: Ban,
    variant: "danger",
    ask: "Revoke this team? This cannot be undone and releases their names and emails.",
    done: "Revoked.",
  },
  delete: {
    run: deleteTeam,
    label: "Delete team",
    icon: Trash2,
    variant: "danger",
    ask: "Delete this team and its members from the event? This erases the records and cannot be undone.",
    done: "Deleted.",
  },
} as const;

export function TeamActions({ id, actions }: { id: string; actions: (keyof typeof ACTIONS)[] }) {
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {actions.map((key) => {
        const a = ACTIONS[key];
        return (
          <BlockButton
            key={key}
            variant={a.variant}
            size="sm"
            disabled={busy}
            onClick={async () => {
              if (!confirm(a.ask)) return;
              setBusy(true);
              const r = await a.run(id);
              setBusy(false);
              setMessage(r.ok ? a.done : r.error);
            }}
          >
            <a.icon aria-hidden="true" />
            {a.label}
          </BlockButton>
        );
      })}
      <span role="status" className="ml-1 text-[13px] text-[color:var(--bjork-text-muted)]">
        {message}
      </span>
    </div>
  );
}
