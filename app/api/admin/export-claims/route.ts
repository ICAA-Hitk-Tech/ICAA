import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { userCategories } from "@/lib/ids";
import { CATEGORIES } from "@/constants/2027/categories";
import { MEAL_SLOTS, SLOT_IDS } from "@/constants/2027/mealSlots";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const csvCell = (v: string) => `"${(v || "").replace(/"/g, '""')}"`;

/**
 * GET /api/admin/export-claims
 *   ?slot=D1_LUNCH          one slot (default: all slots)
 *   &category=AUT           only users holding that category (any of their PIDs)
 *   &status=served|remaining
 */
export async function GET(req: NextRequest) {
  const isAuth = await getAdminSession();
  if (!isAuth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(req.url);
  const slotParam = url.searchParams.get("slot");
  const catParam = url.searchParams.get("category")?.toUpperCase() || null;
  const statusParam = url.searchParams.get("status");

  const slot = slotParam && SLOT_IDS.includes(slotParam) ? slotParam : null;
  const category = catParam && catParam in CATEGORIES ? catParam : null;
  const status =
    statusParam === "served" || statusParam === "remaining" ? statusParam : null;

  const db = await getDb();
  const users = await db.collection("users").find().toArray();
  const allClaims = await db
    .collection("meal_claims")
    .find()
    .sort({ claimedAt: 1 })
    .toArray();

  const claimMap = new Map<
    string,
    { claimedAt: Date | string; claimedBy: string }
  >();
  for (const c of allClaims) {
    claimMap.set(`${c.userId}__${c.slot}`, {
      claimedAt: c.claimedAt,
      claimedBy: c.claimedBy || c.volunteer || "",
    });
  }

  const targetSlots = slot ? [slot] : SLOT_IDS;
  const sections: string[] = [];

  for (const s of targetSlots) {
    const label = MEAL_SLOTS.find((m) => m.id === s)?.label ?? s;
    const rows = users
      .map((u) => ({ u, cats: userCategories(u.PIDs) as string[] }))
      .filter(({ u }) => (u.foodSlots ?? []).includes(s))
      .filter(({ cats }) => !category || cats.includes(category))
      .map(({ u, cats }) => ({ u, cats, claim: claimMap.get(`${u._id}__${s}`) }))
      .filter(({ claim }) =>
        status === "served" ? !!claim : status === "remaining" ? !claim : true,
      )
      .sort((a, b) => String(a.u.name).localeCompare(String(b.u.name)));

    const heading = [
      label,
      `(${s})`,
      category ? `· ${CATEGORIES[category as keyof typeof CATEGORIES].role}` : "",
      status ? `· ${status}` : "",
    ]
      .filter(Boolean)
      .join(" ");
    sections.push(`# ${heading} — ${rows.length} rows`);
    sections.push(
      "name,primaryPid,categories,roles,served,claimedAt,claimedBy,userId",
    );

    for (const { u, cats, claim } of rows) {
      const claimedAt = claim?.claimedAt
        ? new Date(claim.claimedAt).toISOString()
        : "";
      sections.push(
        [
          csvCell(u.name),
          u.PIDs?.[0] || "",
          csvCell(cats.join("; ")),
          csvCell(
            cats
              .map((c) => CATEGORIES[c as keyof typeof CATEGORIES].role)
              .join("; "),
          ),
          claim ? "YES" : "NO",
          claimedAt,
          csvCell(claim?.claimedBy || ""),
          String(u._id),
        ].join(","),
      );
    }

    sections.push("");
  }

  const csv = sections.join("\n");
  const suffix = [
    slot ?? "all_slots",
    category?.toLowerCase(),
    status,
  ]
    .filter(Boolean)
    .join("_");

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="icaa2027_meal_roster_${suffix}_${Date.now()}.csv"`,
    },
  });
}
