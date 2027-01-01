import { type NextRequest } from "next/server";
import { db, type UserDoc } from "@/lib/db";
import { ID_RE, mayHaveProceedings, parsePid } from "@/lib/ids";
import { certificatesReleased, proceedingsFileId } from "@/lib/flags";
import { openDriveCertificate } from "@/lib/drive";
import { CATEGORIES, hasCertificate } from "@/constants/2027/categories";
import { PROCEEDINGS_BOOK } from "@/constants/2027/proceedingsBook";
import { hit } from "@/lib/ratelimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const notFound = () =>
  new Response("Not found", {
    status: 404,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });

/** n = the certificate's place in the person's PIDs, or "proceedings" (authors only). */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; n: string }> },
) {
  const { id, n: nStr } = await params;
  if (!ID_RE.test(id)) return notFound();

  const book = nStr === "proceedings";
  const n = parseInt(nStr, 10);
  if (!book && (isNaN(n) || n < 0 || String(n) !== nStr)) return notFound();

  const d = await db();

  // Rate-limit: 30 requests per minute per (ip + id)
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    "unknown";
  const rlKey = `cert_dl:${ip}:${id}`;
  const rl = await hit(d, rlKey, { max: 30, windowMs: 60 * 1000 });
  if (!rl.allowed) {
    return new Response("Too many requests", {
      status: 429,
      headers: {
        "Retry-After": String(rl.retryAfterSec),
        "Cache-Control": "private, no-store",
      },
    });
  }

  const user = await d.collection<UserDoc>("users").findOne({ _id: id });
  if (!user || !user.PIDs || (!book && n >= user.PIDs.length)) return notFound();

  if (book) {
    // The same 404 as for a made-up link, so it gives nothing away
    const bookId = mayHaveProceedings(user.PIDs) ? await proceedingsFileId() : null;
    return bookId ? sendPdf(bookId, PROCEEDINGS_BOOK.downloadName) : notFound();
  }

  const pid = user.PIDs[n];
  const certEntry = user.certs?.[pid];
  const fileId =
    typeof certEntry === "string" ? certEntry : certEntry?.fileId;
  if (!fileId) return notFound();

  const released = await certificatesReleased();
  if (!released) return notFound();

  const parsed = parsePid(pid);
  if (!parsed || !hasCertificate(parsed.cat)) return notFound();

  const certTitle = CATEGORIES[parsed.cat].certificate ?? "Certificate";
  const filename = `ICAA2027-${certTitle.replace(/\s+/g, "-")}.pdf`;
  return sendPdf(fileId, filename);
}

async function sendPdf(fileId: string, filename: string) {
  try {
    const stream = await openDriveCertificate(fileId);

    return new Response(stream, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "private, no-store",
        "X-Robots-Tag": "noindex, nofollow",
        "Referrer-Policy": "no-referrer",
      },
    });
  } catch (err) {
    console.error("Error opening PDF from Google Drive:", err);
    return new Response("File temporarily unavailable", { status: 502 });
  }
}
