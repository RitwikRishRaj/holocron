"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import OtpInput from "@/components/pinui/OtpInput";
import { fieldClass } from "@/components/ui/app-dashboard-shell-utils/app-block-kit";
import { login } from "../actions";
export function LoginForm() {
  const router = useRouter();
  const [username, setUsername] = useState(""),
    [error, setError] = useState("");
  return (
    <div className="mt-6 grid gap-5">
      <label className="grid gap-1.5 text-[13px] font-medium">
        Username
        <input
          className={fieldClass}
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
        />
      </label>
      <OtpInput
        length={6}
        theme="dark"
        hint="Enter your 6-digit PIN."
        verify={async (pin) => {
          const result = await login(username, pin);
          setError(result.ok ? "" : result.error);
          return result.ok;
        }}
        onSuccess={() => router.replace("/")}
      />
      <p role="alert" className="min-h-5 text-center text-[13px] text-[color:var(--blk-error)]">
        {error}
      </p>
    </div>
  );
}
