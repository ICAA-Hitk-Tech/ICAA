import { type NextRequest } from "next/server";
import { ObjectId, type Filter } from "mongodb";
import { getAdminSession } from "@/lib/auth";
import { db, type UserDoc, type ScanLogDoc } from "@/lib/db";
import { json } from "@/lib/http";
import { SLOT_IDS } from "@/constants/2027/mealSlots";
import { DAY_IDS } from "@/lib/mealAccess";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

type LogDoc = ScanLogDoc & { _id: ObjectId };

let indexesReady: Promise<unknown> | null = null;
async function logsCollection() {
  const col = (await db()).collection<LogDoc>("scan_log");
  indexesReady ??= Promise.all([
    col.createIndex({ claimedAt: -1, _id: -1 }),
    col.createIndex({ slot: 1, claimedAt: -1 }),
    col.createIndex({ userId: 1, claimedAt: -1 }),
  ]).catch(() => (indexesReady = null));
  await indexesReady;
  return col;
}

/**
 * GET /api/admin/logs
 *   ?slot=D1_LUNCH          optional, one meal slot
 *   &result=all|ok|denied|attendance   optional
 *   &q=anita                optional, participant name or PID
 *   &before=<ts>_<id>       next page (older), cursor from previous response
 *   &after=<iso ts>         only entries newer than this (live polling)
 *   &limit=50
 *
 * Newest first. Uses indexes + cursor paging, so each call reads at most
 * `limit` log rows plus the names for those rows.
 */
export async function GET(req: NextRequest) {
  if (!(await getAdminSession())) return json({ error: "Unauthorized" }, 401);

  const sp = req.nextUrl.searchParams;
  const slot = sp.get("slot");
  const result = sp.get("result");
  const q = (sp.get("q") ?? "").trim().slice(0, 80);
  const limit = Math.min(
    MAX_LIMIT,
    Math.max(1, Number.parseInt(sp.get("limit") ?? "", 10) || DEFAULT_LIMIT),
  );

  const d = await db();
  const logs = await logsCollection();
  const users = d.collection<UserDoc>("users");

  // Base filter (slot + search) — used for counts as well as the list
  const base: Filter<LogDoc> = {};
  if (slot && (SLOT_IDS as readonly string[]).includes(slot)) base.slot = slot;
  else if (slot && DAY_IDS.includes(slot)) base.slot = slot; // attendance day
  if (q) {
    const rx = new RegExp(esc(q), "i");
    const ids = (
      await users
        .find({ $or: [{ name: rx }, { PIDs: rx }] }, { projection: { _id: 1 } })
        .limit(500)
        .toArray()
    ).map((u) => u._id);
    base.userId = { $in: ids };
  }

  const list: Filter<LogDoc> = { ...base };
  // Attendance rows have kind "attendance"; older meal rows have no kind
  const meal = { kind: { $ne: "attendance" as const } };
  const att = { kind: "attendance" as const };
  if (result === "ok") Object.assign(list, meal, { status: "OK" });
  if (result === "denied") Object.assign(list, meal, { status: { $ne: "OK" } });
  if (result === "attendance") Object.assign(list, att);

  const after = sp.get("after");
  const before = sp.get("before");
  if (after) {
    const t = new Date(after);
    if (!Number.isNaN(t.getTime())) list.claimedAt = { $gt: t };
  } else if (before) {
    const [ts, id] = before.split("_");
    const t = new Date(ts);
    if (!Number.isNaN(t.getTime()) && id && ObjectId.isValid(id)) {
      list.$or = [
        { claimedAt: { $lt: t } },
        { claimedAt: t, _id: { $lt: new ObjectId(id) } },
      ];
    }
  }

  const [rows, total, ok, mealTotal, present, attTotal] = await Promise.all([
    logs
      .find(list)
      .sort({ claimedAt: -1, _id: -1 })
      .limit(limit + 1)
      .toArray(),
    logs.countDocuments(base),
    logs.countDocuments({ ...base, ...meal, status: "OK" }),
    logs.countDocuments({ ...base, ...meal }),
    logs.countDocuments({ ...base, ...att, status: "PRESENT" }),
    logs.countDocuments({ ...base, ...att }),
  ]);

  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;

  // Names only for the users on this page
  const userIds = [...new Set(page.map((r) => r.userId).filter(Boolean))];
  const names = new Map(
    (
      await users
        .find({ _id: { $in: userIds } }, { projection: { name: 1 } })
        .toArray()
    ).map((u) => [u._id, u.name]),
  );

  const items = page.map((r) => ({
    _id: r._id.toString(),
    kind: r.kind === "attendance" ? ("attendance" as const) : ("meal" as const),
    ts: (r.claimedAt instanceof Date ? r.claimedAt : new Date(r.claimedAt)).toISOString(),
    slot: r.slot || "—",
    volunteer: r.volunteer || "unknown",
    success: r.status === "OK" || r.status === "PRESENT",
    reason: r.status,
    pid: r.userId || r.rawIdPrefix || "",
    name: (r.userId && names.get(r.userId)) || r.rawIdPrefix || "—",
  }));

  const last = page[page.length - 1];
  return json({
    items,
    nextCursor:
      hasMore && last && !after
        ? `${new Date(last.claimedAt).toISOString()}_${last._id.toString()}`
        : null,
    counts: { total, ok, denied: mealTotal - ok, present, attendance: attTotal },
  });
}
