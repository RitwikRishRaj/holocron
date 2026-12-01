"use client";
import { useState } from "react";
import { KeyRound, Pencil, Trash2, UserPlus, X } from "lucide-react";
import { ROLES, type Role } from "@/lib/roles";
import {
  BlockButton,
  IconButton,
  InitialsAvatar,
  fieldClass,
} from "@/components/ui/app-dashboard-shell-utils/app-block-kit";
import { Badge, Panel, td, th } from "@/components/ui/page";
import { createStaff, removeStaff, setRoles } from "../../actions";

const picked = (form: FormData) => form.getAll("roles").map(String);
const ROLE_BADGE: Record<Role, { label: string; tone: "warning" | "neutral" | "info" | "success" }> = {
  superadmin: { label: "Superadmin", tone: "warning" },
  admin: { label: "Admin", tone: "neutral" },
  evaluator: { label: "Evaluator", tone: "info" },
  receptionist: { label: "Receptionist", tone: "success" },
};

function RoleBoxes({ checked = [], legend }: { checked?: Role[]; legend: string }) {
  return (
    <fieldset className="flex flex-wrap gap-1.5">
      <legend className="sr-only">{legend}</legend>
      {ROLES.map((role) => (
        <label
          key={role}
          className="inline-flex h-8 cursor-pointer select-none items-center gap-2 rounded-[8px] border border-[color:var(--bjork-border)] bg-[var(--bjork-surface)] px-2.5 text-[13px] transition-colors hover:bg-[var(--bjork-surface-hover)] has-checked:border-[color:var(--bjork-text)] has-checked:bg-[var(--bjork-surface-active)] has-focus-visible:outline-2 has-focus-visible:outline-[color:var(--bjork-accent)]"
        >
          <input
            type="checkbox"
            name="roles"
            value={role}
            defaultChecked={checked.includes(role)}
            className="size-3.5 accent-[var(--bjork-text)]"
          />
          {ROLE_BADGE[role].label}
        </label>
      ))}
    </fieldset>
  );
}

type Member = { id: string; username: string; roles: Role[] };

export function StaffManager({ staff }: { staff: Member[] }) {
  // One piece of state per concern, so a message never outlives the action it describes.
  const [created, setCreated] = useState<{ username: string; pin: string }>(),
    [createError, setCreateError] = useState(""),
    [editing, setEditing] = useState<string>(),
    [rowNote, setRowNote] = useState<{ id: string; text: string; error: boolean }>(),
    [busy, setBusy] = useState<string>();

  const note = (id: string, text: string, error = false) => setRowNote({ id, text, error });

  return (
    <>
      <Panel aria-labelledby="create-heading" className="p-5 @3xl/main:p-6">
        <h2 id="create-heading" className="text-[15px] font-semibold">
          New account
        </h2>
        <form
          className="mt-4 grid gap-4 @3xl/main:grid-cols-[minmax(0,260px)_1fr_auto] @3xl/main:items-end"
          action={async (form) => {
            setRowNote(undefined);
            setEditing(undefined);
            const r = await createStaff(String(form.get("username") ?? ""), picked(form));
            setCreated(r.ok ? { username: r.username, pin: r.pin } : undefined);
            setCreateError(r.ok ? "" : r.error);
          }}
        >
          <label className="grid gap-1.5 text-[13px] font-medium">
            Username
            <input
              name="username"
              required
              minLength={3}
              maxLength={40}
              pattern="[A-Za-z0-9\-]{3,40}"
              title="3 to 40 letters, digits or hyphens"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="e.g. asha-desk"
              className={fieldClass}
            />
          </label>
          <div className="grid gap-1.5">
            <span className="text-[13px] font-medium">Roles</span>
            <RoleBoxes legend="Roles for the new account" />
          </div>
          <BlockButton type="submit">
            <UserPlus aria-hidden="true" />
            Create account
          </BlockButton>
        </form>
        <p className="mt-2 text-[12.5px] text-[color:var(--bjork-text-muted)]">
          Letters, digits and hyphens; stored in lowercase. The 6-digit PIN is generated for you.
        </p>
        <div aria-live="polite">
          {createError && (
            <p role="alert" className="mt-3 text-[13px] text-[color:var(--blk-error)]">
              {createError}
            </p>
          )}
          {created && (
            <div className="mt-4 flex flex-wrap items-center gap-4 rounded-[12px] border border-[color:var(--blk-warning-soft)] bg-[var(--blk-warning-soft)] p-4">
              <KeyRound aria-hidden="true" className="size-5 text-[color:var(--blk-warning)]" />
              <div className="font-mono text-[15px] tracking-[0.02em]">
                {created.username} <span className="text-[color:var(--bjork-text-soft)]">/</span>{" "}
                <strong>{created.pin}</strong>
              </div>
              <p className="flex-1 text-[12.5px] text-[color:var(--blk-warning)]">
                Account created. Share these now: the PIN is stored hashed and cannot be shown again.
              </p>
              <IconButton label="Dismiss" size="sm" onClick={() => setCreated(undefined)}>
                <X />
              </IconButton>
            </div>
          )}
        </div>
      </Panel>

      <Panel>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[13.5px]">
            <caption className="sr-only">Active staff accounts</caption>
            <thead className="bg-[var(--bjork-panel)]">
              <tr className="border-b border-[color:var(--bjork-border)]">
                <th scope="col" className={th}>Account</th>
                <th scope="col" className={th}>Roles</th>
                <th scope="col" className={th}>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {staff.map((s) => {
                const protectedRow = s.roles.includes("superadmin");
                const isEditing = editing === s.id;
                const rowMessage = rowNote?.id === s.id ? rowNote : undefined;
                return (
                  <tr key={s.id} className="border-b border-[color:var(--bjork-border)] last:border-b-0">
                    <td className={td}>
                      <span className="flex items-center gap-2.5">
                        <InitialsAvatar name={s.username} size={28} />
                        <span className="font-medium">{s.username}</span>
                      </span>
                    </td>
                    <td className={td}>
                      {isEditing ? (
                        <form
                          className="flex flex-wrap items-center gap-2"
                          action={async (form) => {
                            setBusy(s.id);
                            const r = await setRoles(s.id, picked(form));
                            setBusy(undefined);
                            if (r.ok) {
                              setEditing(undefined);
                              note(s.id, "Roles updated.");
                            } else note(s.id, r.error, true);
                          }}
                        >
                          <RoleBoxes checked={s.roles} legend={`Roles for ${s.username}`} />
                          <BlockButton type="submit" size="sm" disabled={busy === s.id}>
                            Save
                          </BlockButton>
                          <BlockButton
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              setEditing(undefined);
                              setRowNote(undefined);
                            }}
                          >
                            Cancel
                          </BlockButton>
                        </form>
                      ) : (
                        <span className="flex flex-wrap items-center gap-1.5">
                          {s.roles.map((r) => (
                            <Badge key={r} tone={ROLE_BADGE[r].tone}>
                              {ROLE_BADGE[r].label}
                            </Badge>
                          ))}
                        </span>
                      )}
                      {rowMessage && (
                        <p
                          role={rowMessage.error ? "alert" : "status"}
                          className={`mt-1.5 text-[12.5px] ${rowMessage.error ? "text-[color:var(--blk-error)]" : "text-[color:var(--bjork-text-muted)]"}`}
                        >
                          {rowMessage.text}
                        </p>
                      )}
                    </td>
                    <td className={`${td} text-right`}>
                      {protectedRow ? (
                        <span className="text-[12.5px] text-[color:var(--bjork-text-muted)]">Protected</span>
                      ) : (
                        !isEditing && (
                          <span className="inline-flex gap-1.5">
                            <BlockButton
                              variant="secondary"
                              size="sm"
                              onClick={() => {
                                setEditing(s.id);
                                setRowNote(undefined);
                              }}
                            >
                              <Pencil aria-hidden="true" />
                              Modify roles
                            </BlockButton>
                            <BlockButton
                              variant="danger"
                              size="sm"
                              aria-label={`Remove ${s.username}`}
                              disabled={busy === s.id}
                              onClick={async () => {
                                if (!confirm(`Remove ${s.username}? Their sessions end immediately.`)) return;
                                setBusy(s.id);
                                const r = await removeStaff(s.id);
                                setBusy(undefined);
                                if (!r.ok) note(s.id, r.error, true);
                              }}
                            >
                              <Trash2 aria-hidden="true" />
                              Remove
                            </BlockButton>
                          </span>
                        )
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  );
}
