import { NextResponse } from "next/server";
import { z } from "zod";
import { rows, sql } from "@/lib/db";
import {
  ApiError,
  body,
  credential,
  hash,
  sameOrigin,
  setCookie,
  throttle,
} from "@/lib/security";
import {
  authorizedTeam,
  createRegistration,
  verifyTicket,
} from "@/lib/registrations";
import { ticketPdf, ticketPng, ticketSvg } from "@/lib/tickets";
import { parse, submissionTeam, submitProject, teamCode } from "@/lib/submissions";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const json = (value: unknown, status = 200) =>
  NextResponse.json(value, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
type Context = { params: Promise<{ path: string[] }> };
async function handle(req: Request, ctx: Context) {
  try {
    const parts = (await ctx.params).path,
      p = parts.join("/"),
      url = new URL(req.url),
      method = req.method;
    if (method === "POST") sameOrigin(req);
    if (p === "registrations" && method === "POST") {
      await throttle(req, "registration", 12);
      return json(
        await createRegistration(
          await body(req),
          req.headers.get("idempotency-key"),
        ),
        201,
      );
    }
    if (p.startsWith("submissions") && method === "POST") {
      if (process.env.SUBMISSIONS_OPEN !== "true")
        throw new ApiError(403, "CLOSED", "Project submissions are not open.");
      // Generous per IP: every team submits from the venue Wi-Fi near the deadline.
      await throttle(req, "submission", 300);
      const input = await body(req);
      if (p === "submissions/check") {
        const team = await submissionTeam(parse(teamCode, input?.code));
        return json({ teamName: team.team_name, submittedAt: team.submitted_at });
      }
      if (p === "submissions") return json(await submitProject(input));
    }
    if (p === "registrations/recover" && method === "POST") {
      await throttle(req, "recover", 10);
      const data = z
        .object({ key: z.string().regex(/^[\w-]{32,100}$/) })
        .parse(await body(req));
      const found = await rows<{ public_registration_id: string }>(
        sql`SELECT public_registration_id FROM teams WHERE idempotency_hash=${hash(data.key)}`,
      );
      if (!found[0])
        throw new ApiError(
          404,
          "NOT_FOUND",
          "No registration found for this recovery key.",
        );
      await setCookie(
        `holo_${found[0].public_registration_id}`,
        credential("access", data.key),
        2592000,
      );
      return json({ id: found[0].public_registration_id });
    }
    if (parts[0] === "registrations" && parts[1] && method === "GET") {
      const team = await authorizedTeam(parts[1]);
      if (parts.length === 2) return json(team);
      if (parts[2] === "ticket" && parts.length === 3) {
        await throttle(req, "ticket-export", 40);
        const format = url.searchParams.get("format") || "svg";
        if (!["png", "pdf", "svg"].includes(format))
          throw new ApiError(400, "FORMAT", "Choose PNG or PDF.");
        const data =
          format === "pdf"
            ? await ticketPdf(team)
            : format === "png"
              ? await ticketPng(team)
              : await ticketSvg(team);
        return new Response(
          typeof data === "string" ? data : new Uint8Array(data),
          {
            headers: {
              "Content-Type":
                format === "pdf"
                  ? "application/pdf"
                  : format === "png"
                    ? "image/png"
                    : "image/svg+xml",
              "Content-Disposition": `${format === "svg" ? "inline" : "attachment"}; filename="HOL0CRON-${team.public_registration_id}.${format}"`,
              "Cache-Control": "private, no-store",
            },
          },
        );
      }
    }
    if (
      parts[0] === "tickets" &&
      parts[1] === "verify" &&
      parts[2] &&
      method === "GET"
    ) {
      await throttle(req, "verify", 100);
      return json(await verifyTicket(parts[2]));
    }
    throw new ApiError(404, "NOT_FOUND", "Endpoint not found.");
  } catch (e) {
    if (e instanceof ApiError)
      return json({ error: { code: e.code, message: e.message } }, e.status);
    if (e instanceof z.ZodError)
      return json(
        {
          error: { code: "VALIDATION", message: "Check the supplied fields." },
        },
        422,
      );
    console.error("API failure", {
      type: e instanceof Error ? e.name : "Unknown",
    });
    return json(
      {
        error: {
          code: "UNAVAILABLE",
          message:
            "The service could not complete this request. Retry with the same submission key.",
        },
      },
      503,
    );
  }
}
export const GET = handle;
export const POST = handle;
