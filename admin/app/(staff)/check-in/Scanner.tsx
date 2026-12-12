"use client";
import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { Camera, CameraOff, Check } from "lucide-react";
import { BlockButton } from "@/components/ui/app-dashboard-shell-utils/app-block-kit";
import { Badge, Panel } from "@/components/ui/page";
import { checkIn, inspectTicket } from "../../actions";

type Ticket = Extract<Awaited<ReturnType<typeof inspectTicket>>, { ok: true }>;
const LABEL: Record<Ticket["status"], string> = {
  valid: "Ready to check in",
  already_checked_in: "Already checked in",
  revoked: "Revoked · do not admit",
  waitlisted: "Waitlisted · may check in",
  invalid: "Unknown · do not admit",
  missed_first_half: "Missed the first half · do not admit",
};
// jsQR is CPU-bound; decoding a downscaled frame keeps phones responsive.
const MAX_WIDTH = 640;

export function Scanner() {
  const video = useRef<HTMLVideoElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    stream = useRef<MediaStream>(null),
    scanning = useRef(false);
  const [cameraOn, setCameraOn] = useState(false),
    [ticket, setTicket] = useState<Ticket>(),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);

  function tick() {
    if (!scanning.current) return;
    const v = video.current!,
      c = canvas.current!;
    if (v.readyState >= v.HAVE_ENOUGH_DATA && v.videoWidth) {
      const scale = Math.min(1, MAX_WIDTH / v.videoWidth);
      c.width = Math.round(v.videoWidth * scale);
      c.height = Math.round(v.videoHeight * scale);
      const ctx = c.getContext("2d", { willReadFrequently: true })!;
      ctx.drawImage(v, 0, 0, c.width, c.height);
      const img = ctx.getImageData(0, 0, c.width, c.height);
      const code = jsQR(img.data, img.width, img.height);
      if (code) {
        scanning.current = false;
        void inspect(code.data);
        return;
      }
    }
    requestAnimationFrame(tick);
  }

  function resume() {
    setTicket(undefined);
    if (stream.current) {
      scanning.current = true;
      requestAnimationFrame(tick);
    }
  }

  async function start() {
    setMessage("");
    if (!navigator.mediaDevices?.getUserMedia)
      return setMessage("Camera unavailable. Open this page over HTTPS.");
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false,
      });
      video.current!.srcObject = stream.current;
      await video.current!.play();
      setCameraOn(true);
      resume();
    } catch {
      setMessage("Camera permission was denied or no camera was found.");
    }
  }

  function stop() {
    scanning.current = false;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setCameraOn(false);
  }
  useEffect(() => stop, []);

  async function inspect(text: string) {
    setBusy(true);
    const r = await inspectTicket(text);
    setBusy(false);
    if (r.ok) {
      setTicket(r);
      setMessage("");
    } else {
      setMessage(r.error);
      // Pause so the same unreadable code is not resubmitted every frame.
      setTimeout(resume, 1500);
    }
  }

  async function admit() {
    if (!ticket) return;
    setBusy(true);
    const r = await checkIn(ticket.token);
    setBusy(false);
    if (r.ok) {
      setMessage(`${ticket.teamName} checked in${ticket.half === 2 ? " for the second half" : ""}.`);
      setTicket({ ...ticket, status: "already_checked_in" } as Ticket);
    } else setMessage(r.error);
  }

  const tone = ticket?.status === "valid" ? "success" : ticket?.status === "already_checked_in" ? "info" : ticket?.status === "waitlisted" ? "warning" : "error";
  return (
    <div className="grid gap-3 @4xl/main:grid-cols-[minmax(0,1fr)_340px] @4xl/main:items-start">
      <Panel className="overflow-hidden">
        <div className="relative grid aspect-[4/3] place-items-center @4xl/main:aspect-video bg-[var(--bjork-panel)]">
          <video
            ref={video}
            muted
            playsInline
            aria-label="Camera preview"
            hidden={!cameraOn}
            className="absolute inset-0 size-full object-cover"
          />
          {cameraOn ? (
            // Viewfinder corners; purely decorative.
            <span aria-hidden="true" className="pointer-events-none absolute inset-[18%] rounded-[18px] border-2 border-dashed border-white/70" />
          ) : (
            <div className="grid justify-items-center gap-3 p-6 text-center">
              <span className="grid size-12 place-items-center rounded-full bg-[var(--bjork-surface-active)]">
                <Camera aria-hidden="true" className="size-5 text-[color:var(--bjork-text-medium)]" />
              </span>
              <p className="max-w-[34ch] text-[13px] text-[color:var(--bjork-text-muted)]">
                Point the camera at the QR code on the team ticket. On phones, use the back camera.
              </p>
            </div>
          )}
          <canvas ref={canvas} hidden />
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-[color:var(--bjork-border)] p-3">
          <span role="status" className="text-[13px] text-[color:var(--bjork-text-muted)]">
            {busy ? "Checking…" : message || (cameraOn ? "Scanning…" : "Camera off")}
          </span>
          {cameraOn ? (
            <BlockButton variant="secondary" size="sm" onClick={stop}>
              <CameraOff aria-hidden="true" />
              Stop camera
            </BlockButton>
          ) : (
            <BlockButton size="sm" onClick={start}>
              <Camera aria-hidden="true" />
              Start camera
            </BlockButton>
          )}
        </div>
      </Panel>
      <Panel aria-live="polite" className="p-5">
        {ticket ? (
          <>
            <Badge tone={tone}>
              {ticket.half === 2 && ticket.status !== "invalid" && ticket.status !== "revoked" ? "Second half · " : ""}
              {LABEL[ticket.status]}
            </Badge>
            <h2 className="mt-3 text-[19px] font-semibold tracking-[-0.01em]">
              {ticket.teamName ?? "Unknown ticket"}
            </h2>
            {ticket.registrationId && (
              <p className="mt-1 font-mono text-[12.5px] text-[color:var(--bjork-text-muted)]">{ticket.registrationId}</p>
            )}
            <div className="mt-5 flex flex-wrap gap-2">
              {(ticket.status === "valid" || ticket.status === "waitlisted") && (
                <BlockButton disabled={busy} onClick={admit}>
                  <Check aria-hidden="true" />
                  Check in team
                </BlockButton>
              )}
              <BlockButton variant="secondary" disabled={busy} onClick={resume}>
                Scan next
              </BlockButton>
            </div>
          </>
        ) : (
          <p className="text-[13px] leading-relaxed text-[color:var(--bjork-text-muted)]">
            The scanned team appears here. Nobody is checked in until you press <strong>Check in team</strong>.
          </p>
        )}
      </Panel>
    </div>
  );
}
