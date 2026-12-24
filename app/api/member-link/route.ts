import { NextResponse } from "next/server";
import { adminLinkVisible } from "@/lib/flags";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Where the footer's "Member Login" goes: the staff address while the switch
 * is on, null while it is off (so the address is never given out then).
 * The CDN keeps the answer for 30 s, so visitors don't each cost a function
 * call and a switch change reaches everyone within about half a minute.
 */
export async function GET() {
  try {
    const slug = process.env.SCANNER_SLUG;
    const href =
      slug && (await adminLinkVisible()) ? `/${encodeURIComponent(slug)}` : null;
    return NextResponse.json(
      { href },
      {
        headers: {
          "Cache-Control": "public, max-age=0, s-maxage=30",
          "X-Robots-Tag": "noindex",
        },
      },
    );
  } catch {
    return NextResponse.json(
      { href: null },
      { headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } },
    );
  }
}
