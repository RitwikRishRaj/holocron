import { ticketTeam } from "@/lib/ops";
import { linkValid } from "@/lib/tickets";
import { ticketPdf, ticketPng } from "@/lib/ticket-render";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Public on purpose: phones scan this from the Tickets page without signing in. The signature is the only key.
export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params,
    url = new URL(req.url),
    pdf = url.searchParams.get("format") === "pdf";
  const team =
    /^HL-[0-9A-F]{12}$/.test(code) && linkValid(code, url.searchParams.get("exp") ?? "", url.searchParams.get("sig") ?? "")
      ? await ticketTeam(code)
      : undefined;
  if (!team)
    return new Response("This ticket link has expired. Ask the help desk for a new one.", {
      status: 403,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  return new Response(new Uint8Array(pdf ? await ticketPdf(team) : await ticketPng(team)), {
    headers: {
      "Content-Type": pdf ? "application/pdf" : "image/png",
      "Content-Disposition": `attachment; filename="HOL0CRON-${code}.${pdf ? "pdf" : "png"}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
