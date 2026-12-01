import { redirect } from "next/navigation";
import { currentStaff } from "@/lib/session";
import { LoginForm } from "./LoginForm";
export default async function LoginPage() {
  if (await currentStaff()) redirect("/");
  return (
    <main id="main" className="grid min-h-dvh place-items-center bg-[var(--bjork-bg)] px-4 py-12">
      <div className="w-full max-w-[460px]">
        <div className="mb-8 flex items-center gap-2.5">
          <span aria-hidden="true" className="grid size-8 place-items-center rounded-[9px] bg-[var(--blk-accent-fill)]">
            <svg viewBox="0 0 20 20" className="size-[18px]" fill="none">
              <path d="M4 15.5V4.5M16 15.5V4.5M4 10h12" stroke="var(--blk-accent-fill-ink)" strokeWidth="2.2" strokeLinecap="round" />
              <circle cx="10" cy="10" r="2.1" fill="var(--blk-accent-fill-ink)" />
            </svg>
          </span>
          <span className="text-[14px] font-semibold tracking-[0.02em]">HOL0CRON Control</span>
        </div>
        <div className="rounded-[20px] border border-[color:var(--bjork-border)] bg-[var(--bjork-surface)] p-7 shadow-[var(--bjork-shadow-panel)]">
          <h1 className="font-bjork-display text-[34px] italic leading-none tracking-[-0.02em]">Sign in</h1>
          <p className="mt-2.5 text-[13.5px] text-[color:var(--bjork-text-muted)]">
            Use the username and 6-digit PIN your admin gave you.
          </p>
          <LoginForm />
        </div>
        <p className="mt-6 text-center text-[12px] text-[color:var(--bjork-text-soft)]">Staff only. Sessions last 12 hours.</p>
      </div>
    </main>
  );
}
