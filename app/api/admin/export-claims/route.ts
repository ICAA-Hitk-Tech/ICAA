import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { logAdmin } from "@/lib/adminLog";
import { getDb } from "@/lib/db";
import { userCategories } from "@/lib/ids";
import { buildXlsx, type Cell, type Sheet } from "@/lib/xlsx";
import { CATEGORIES } from "@/constants/2027/categories";
import { MEAL_SLOTS, SLOT_IDS } from "@/constants/2027/mealSlots";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HEADER = ["Name", "PID", "Categories", "Roles", "Served", "Served at (IST)", "Served by"];
const WIDTHS = [32, 18, 14, 26, 9, 18, 20];

/** "2027-01-06 12:38" in India time: readable, and sorts correctly. */
const IST = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const istTime = (d: Date | string | undefined) =>
  d ? IST.format(new Date(d)).replace(",", "") : "";

const csvCell = (v: Cell) => {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\r\n]/.test(s) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Plain-ASCII file-name parts (no "·" or "—" that Excel or browsers mangle). */
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");

/**
 * GET /api/admin/export-claims
 *   ?slot=D1_LUNCH          one meal -> CSV (default: all meals -> Excel, one sheet per meal)
 *   &category=AUT           only people holding that category (any of their PIDs)
 *   &status=served|remaining
 */
export async function GET(req: NextRequest) {
  if (!(await getAdminSession())) {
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
  await logAdmin(db, req, "Exported meals", slot ?? "All meals");
  const users = await db
    .collection("users")
    .find({}, { projection: { name: 1, PIDs: 1, foodSlots: 1 } })
    .toArray();
  const claims = await db
    .collection("meal_claims")
    .find({}, { projection: { userId: 1, slot: 1, claimedAt: 1, claimedBy: 1, volunteer: 1 } })
    .toArray();

  const claimMap = new Map<string, { claimedAt: Date | string; claimedBy: string }>();
  for (const c of claims) {
    claimMap.set(`${c.userId}__${c.slot}`, {
      claimedAt: c.claimedAt,
      claimedBy: c.claimedBy || c.volunteer || "",
    });
  }

  const people = users.map((u) => ({ u, cats: userCategories(u.PIDs) as string[] }));
  const roleOf = (c: string) => CATEGORIES[c as keyof typeof CATEGORIES]?.role ?? c;

  /** One meal's rows (after filters) plus its unfiltered totals for the summary. */
  function mealRows(s: string) {
    const registered = people
      .filter(({ u }) => (u.foodSlots ?? []).includes(s))
      .filter(({ cats }) => !category || cats.includes(category))
      .map((p) => ({ ...p, claim: claimMap.get(`${p.u._id}__${s}`) }));
    const served = registered.filter((p) => p.claim).length;

    const rows: Cell[][] = registered
      .filter(({ claim }) =>
        status === "served" ? !!claim : status === "remaining" ? !claim : true,
      )
      .sort((a, b) => String(a.u.name).localeCompare(String(b.u.name)))
      .map(({ u, cats, claim }) => [
        u.name ?? "",
        u.PIDs?.[0] ?? "",
        cats.join(", "),
        cats.map(roleOf).join(", "),
        claim ? "Yes" : "No",
        istTime(claim?.claimedAt),
        claim?.claimedBy ?? "",
      ]);

    return { rows, registered: registered.length, served };
  }

  const label = (s: string) => MEAL_SLOTS.find((m) => m.id === s)?.label ?? s;
  const filterText = [
    category ? roleOf(category) : "",
    status === "served" ? "served only" : status === "remaining" ? "remaining only" : "",
  ]
    .filter(Boolean)
    .join(", ");
  const stamp = istTime(new Date()).replace(/[-: ]/g, "").slice(0, 12); // 202701061238

  /* One meal -> CSV (UTF-8 with BOM so Excel shows every character right) */
  if (slot) {
    const { rows } = mealRows(slot);
    const csv =
      "﻿" +
      [HEADER, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") +
      "\r\n";
    const name = ["icaa2027", slug(label(slot)), category?.toLowerCase(), status, stamp]
      .filter(Boolean)
      .join("_");
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${name}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }

  /* All meals -> Excel: a Summary sheet, then one sheet per meal */
  const meals = SLOT_IDS.map((s) => ({ s, ...mealRows(s) }));
  const summary: Cell[][] = [
    ["Meal", "Registered", "Served", "Remaining"],
    ...meals.map((m) => [label(m.s), m.registered, m.served, m.registered - m.served]),
    [],
    ["Exported (IST)", istTime(new Date())],
    ...(filterText ? [["Filter", filterText] as Cell[]] : []),
  ];
  const sheets: Sheet[] = [
    { name: "Summary", rows: summary, widths: [24, 12, 10, 12] },
    ...meals.map((m) => ({ name: label(m.s), rows: [HEADER, ...m.rows], widths: WIDTHS })),
  ];

  const name = ["icaa2027_meal_roster_all_meals", category?.toLowerCase(), status, stamp]
    .filter(Boolean)
    .join("_");
  return new NextResponse(new Uint8Array(buildXlsx(sheets)), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${name}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
