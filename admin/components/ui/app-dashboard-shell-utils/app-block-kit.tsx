"use client";

// Primitives the dashboard shell imports. The source component shipped without this file, so it is
// written here against the --bjork-* / --blk-* tokens in app/globals.css.
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from "react";
import { cn } from "@/lib/utils";

export type AppBlockTheme = "light" | "dark" | "auto";

export const focusRing =
  "outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--bjork-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--bjork-ring-offset)]";

export const blockRoot =
  "@container relative flex w-full overflow-hidden bg-[var(--bjork-bg)] font-sans text-[14px] text-[color:var(--bjork-text)] antialiased";

/** Form controls shared by the admin pages. */
export const fieldClass =
  "h-10 w-full rounded-[9px] border border-[color:var(--bjork-border)] bg-[var(--bjork-field)] px-3 text-[14px] text-[color:var(--bjork-text)] shadow-[var(--bjork-shadow-soft)] outline-none transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] placeholder:text-[color:var(--bjork-text-soft)] focus-visible:border-[color:var(--bjork-accent)] focus-visible:ring-[3px] focus-visible:ring-[color:var(--bjork-accent-soft)]";

export function useAppBlockTheme(theme: AppBlockTheme) {
  // shortcut: colours come from :root (light) and .dark in globals.css; "auto" only sets color-scheme.
  // Add a prefers-color-scheme switch if the dashboard ever needs to follow the OS theme.
  const style: CSSProperties = {
    colorScheme: theme === "auto" ? "light dark" : theme,
  };
  return { style };
}

export function useElementWidth(ref: RefObject<HTMLElement | null>) {
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) =>
      setWidth(entry.contentRect.width),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
  return width;
}

const REDUCE = "(prefers-reduced-motion: reduce)";
export function useBlockReducedMotion() {
  return useSyncExternalStore(
    (notify) => {
      const query = matchMedia(REDUCE);
      query.addEventListener("change", notify);
      return () => query.removeEventListener("change", notify);
    },
    () => matchMedia(REDUCE).matches,
    () => false,
  );
}

export function useAnnouncer() {
  const [message, setMessage] = useState("");
  return {
    announce: setMessage,
    region: (
      <div aria-live="polite" role="status" className="sr-only">
        {message}
      </div>
    ),
  };
}

type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string;
  size?: "sm" | "md";
  pressed?: boolean;
};

export function IconButton({
  label,
  size = "md",
  pressed,
  className,
  children,
  ...props
}: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      className={cn(
        "inline-grid shrink-0 cursor-pointer place-items-center rounded-[9px] text-[color:var(--bjork-text-muted)] transition-colors duration-150 hover:bg-[var(--bjork-surface-hover)] hover:text-[color:var(--bjork-text)] disabled:pointer-events-none disabled:opacity-40",
        size === "sm" ? "size-7 [&_svg]:size-[15px]" : "size-9 [&_svg]:size-[17px]",
        focusRing,
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

type BlockButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "danger";
  size?: "sm" | "md";
};

export function BlockButton({
  variant = "primary",
  size = "md",
  className,
  type = "button",
  ...props
}: BlockButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-[9px] font-medium transition-[background-color,color,transform] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-[15px]",
        size === "sm" ? "h-8 px-3 text-[13px]" : "h-10 px-4 text-[14px]",
        variant === "primary" &&
          "bg-[var(--bjork-text)] text-[color:var(--bjork-inverted-text)] hover:bg-[var(--bjork-text-strong)]",
        variant === "secondary" &&
          "border border-[color:var(--bjork-border)] bg-[var(--bjork-surface)] text-[color:var(--bjork-text)] shadow-[var(--bjork-shadow-soft)] hover:bg-[var(--bjork-surface-hover)]",
        variant === "danger" &&
          "border border-[color:var(--blk-error-soft)] bg-[var(--blk-error-soft)] text-[color:var(--blk-error)] hover:border-[color:var(--blk-error)]",
        focusRing,
        className,
      )}
      {...props}
    />
  );
}

export function Kbd({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <kbd
      className={cn(
        "inline-grid h-5 min-w-5 place-items-center rounded-[5px] border border-[color:var(--bjork-border)] bg-[var(--bjork-panel)] px-1 font-mono text-[11px] text-[color:var(--bjork-text-soft)] transition-opacity",
        className,
      )}
    >
      {children}
    </kbd>
  );
}

export function InitialsAvatar({ name, size = 28 }: { name: string; size?: number }) {
  const initials = name
    .split(/[\s._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");
  return (
    <span
      aria-hidden="true"
      className="grid shrink-0 place-items-center rounded-full border border-[color:var(--bjork-border)] bg-[var(--bjork-surface-active)] font-mono font-medium text-[color:var(--bjork-text-medium)]"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }}
    >
      {initials || "?"}
    </span>
  );
}

/** Modal side drawer on a native <dialog>: focus trap, Escape and inert background come for free. */
export function BlockDrawer({
  open,
  onClose,
  label,
  children,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-label={label}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className="fixed inset-y-0 left-0 m-0 h-full max-h-none w-[min(288px,86vw)] max-w-none flex-col border-r border-[color:var(--bjork-border)] bg-[var(--bjork-panel)] p-0 text-[color:var(--bjork-text)] open:flex backdrop:bg-black/60"
    >
      {children}
    </dialog>
  );
}
