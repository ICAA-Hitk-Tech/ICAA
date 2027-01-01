import { type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { proceedingsFileId, sendDrivePdf } from "@/lib/drive";
import { hit } from "@/lib/ratelimit";
import { PROCEEDINGS_BOOK } from "@/constants/2027/proceedingsBook";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The ICAA 2027 proceedings, for everyone (button on /2027/proceedings). */
export async function GET(req: NextRequest) {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    "unknown";
  // Generous, because everyone on the campus network shares one address
  const rl = await hit(await db(), `book_dl:${ip}`, {
    max: 100,
    windowMs: 60 * 60 * 1000,
  });
  if (!rl.allowed) {
    return new Response("Too many downloads, please try again later", {
      status: 429,
      headers: { "Retry-After": String(rl.retryAfterSec), "Cache-Control": "no-store" },
    });
  }

  const fileId = await proceedingsFileId();
  if (!fileId) {
    return new Response("Not found", {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    });
  }
  return sendDrivePdf(fileId, PROCEEDINGS_BOOK.downloadName);
}
