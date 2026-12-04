"use client";
import { useRef, useState } from "react";

type Found = { teamName: string; submittedAt: string | null };
const when = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

async function post<T>(path: string, data: unknown): Promise<T> {
  const r = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  const json = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(json.error?.message ?? "The archive could not be reached. Try again.");
  return json;
}

// Two steps: the team code is checked first; only then are the links asked for.
export function SubmissionForm() {
  const [code, setCode] = useState(""),
    [team, setTeam] = useState<Found>(),
    [done, setDone] = useState<{ submittedAt: string; updated: boolean }>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  async function run(task: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await task();
      setTimeout(() => heading.current?.focus(), 0);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const step = done ? 2 : team ? 1 : 0;
  const labels = ["Team code", "Project links", "Sealed"];
  return (
    <div className="wizard-layout">
      <aside className="wizard-aside">
        <ol className="steps">
          {labels.map((label, i) => (
            <li key={label} aria-current={step === i ? "step" : undefined}>
              <span>{step > i ? "✓" : `0${i + 1}`}</span>
              {label}
            </li>
          ))}
        </ol>
        <p className="wizard-aside-note">
          Your team code is on your ticket and registration page, like HL-1A2B3C4D5E6F.
        </p>
      </aside>
      <form
        className="form-panel"
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          if (step === 0)
            void run(async () => setTeam(await post<Found>("/api/submissions/check", { code })));
          else if (step === 1)
            void run(async () =>
              setDone(
                await post("/api/submissions", {
                  code,
                  repoUrl: form.get("repoUrl"),
                  liveUrl: form.get("liveUrl"),
                }),
              ),
            );
        }}
      >
        <p className="eyebrow gold">SUBMISSION / 0{step + 1}</p>
        <h2 ref={heading} tabIndex={-1}>
          {step === 2 ? `${team!.teamName} is sealed.` : step === 1 ? team!.teamName : labels[0]}
        </h2>
        <div aria-live="polite">
          {error && (
            <p role="alert" className="notice error">
              {error}
            </p>
          )}
        </div>

        {step === 0 && (
          <label className="field">
            Team code
            <input
              name="code"
              required
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="HL-1A2B3C4D5E6F"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={15}
            />
          </label>
        )}

        {step === 1 && (
          <>
            {team!.submittedAt && (
              <p className="notice">
                Already submitted on {when(team!.submittedAt)}. Sending again replaces those links.
              </p>
            )}
            <div className="field-grid">
              <label className="field">
                GitHub repository
                <input
                  name="repoUrl"
                  type="url"
                  required
                  placeholder="https://github.com/team/project"
                  inputMode="url"
                  autoComplete="url"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={300}
                />
              </label>
              <label className="field">
                Live URL
                <input
                  name="liveUrl"
                  type="url"
                  required
                  placeholder="https://project.example.app"
                  inputMode="url"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={300}
                />
              </label>
            </div>
            <p className="wizard-aside-note">Make the repository public, or the judges cannot open it.</p>
          </>
        )}

        {step === 2 && (
          <p className="notice">
            {done!.updated ? "Links updated" : "Submission received"} on {when(done!.submittedAt)}. You can change
            the links from this page until your project is evaluated.
          </p>
        )}

        <div className="form-actions">
          {step === 1 ? (
            <button
              type="button"
              className="text-button"
              onClick={() => {
                setTeam(undefined);
                setError("");
              }}
            >
              ← Different team
            </button>
          ) : (
            <span className="eyebrow">{step + 1} / 3</span>
          )}
          {step < 2 && (
            <button className="button" disabled={busy} type="submit">
              {busy ? "TRANSMITTING…" : step === 0 ? "CHECK TEAM CODE" : "SUBMIT PROJECT"} <span>↗</span>
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
