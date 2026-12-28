import { type NextRequest } from "next/server";
import { z } from "zod";
import { getAdminSession } from "@/lib/auth";
import {
  db,
  type UserDoc,
  type ClaimDoc,
  type MealBlockDoc,
  type MealAllowDoc,
} from "@/lib/db";
import { logAdmin } from "@/lib/adminLog";
import { json, requireJson } from "@/lib/http";
import { userCategories } from "@/lib/ids";
import {
  MEAL_ALLOWS,
  MEAL_BLOCKS,
  accessFor,
  allowId,
  blockId,
  ensureAccessIndexes,
  getGateCategory,
  isGated,
  offForSlot,
  offIds,
} from "@/lib/mealAccess";
import { SLOT_IDS } from "@/constants/2027/mealSlots";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PAGE_SIZE = 50;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const isSlot = (s: unknown): s is string =>
  typeof s === "string" && (SLOT_IDS as readonly string[]).includes(s);

/**
 * GET /api/admin/meal-access?slot=D1_LUNCH&q=&state=all|on|off&page=1
 * Paged list of participants registered for the slot, with their access.
 * Off = switched off by hand, or (attendance category) not marked present.
 */
export async function GET(req: NextRequest) {
  if (!(await getAdminSession())) return json({ error: "Unauthorized" }, 401);

  const sp = req.nextUrl.searchParams;
  const slot = sp.get("slot");
  if (!isSlot(slot)) return json({ error: "Invalid slot" }, 400);
  const q = (sp.get("q") ?? "").trim().slice(0, 80);
  const state =
    sp.get("state") === "on" || sp.get("state") === "off" ? sp.get("state") : "all";
  const page = Math.max(1, Number.parseInt(sp.get("page") ?? "1", 10) || 1);

  const d = await db();
  await ensureAccessIndexes(d);
  const users = d.collection<UserDoc>("users");

  const off = await offForSlot(d, slot);
  const offList = [...offIds(off)];

  const filter: Record<string, unknown> = { foodSlots: slot };
  if (q) {
    const rx = new RegExp(esc(q), "i");
    filter.$or = [{ name: rx }, { PIDs: rx }];
  }
  if (state === "off") filter._id = { $in: offList };
  if (state === "on") filter._id = { $nin: offList };

  const [registered, offCount, matched, pageUsers] = await Promise.all([
    users.countDocuments({ foodSlots: slot }),
    users.countDocuments({ foodSlots: slot, _id: { $in: offList } }),
    users.countDocuments(filter),
    users
      .find(filter, { projection: { name: 1, PIDs: 1 } })
      .sort({ name: 1, _id: 1 })
      .skip((page - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .toArray(),
  ]);

  const servedSet = new Set(
    (
      await d
        .collection<ClaimDoc>("meal_claims")
        .find(
          { slot, userId: { $in: pageUsers.map((u) => u._id) } },
          { projection: { userId: 1 } },
        )
        .toArray()
    ).map((c) => c.userId),
  );

  return json({
    slot,
    category: off.category,
    registered,
    on: registered - offCount,
    off: offCount,
    /** of `off`: switched off by hand */
    blocked: off.blocked.size,
    /** of `off`: waiting for attendance */
    absent: off.absent.size,
    matched,
    page,
    pageSize: PAGE_SIZE,
    items: pageUsers.map((u) => ({
      userId: u._id,
      name: u.name,
      primaryPid: u.PIDs?.[0] ?? "",
      categories: userCategories(u.PIDs ?? []),
      enabled: !off.blocked.has(u._id) && !off.absent.has(u._id),
      reason: off.blocked.has(u._id)
        ? "blocked"
        : off.absent.has(u._id)
          ? "absent"
          : undefined,
      gated: off.gated.has(u._id),
      present: off.present.has(u._id),
      served: servedSet.has(u._id),
    })),
  });
}

const postSchema = z.union([
  z.object({
    action: z.literal("set"),
    slot: z.string(),
    userId: z.string().min(1).max(200),
    enabled: z.boolean(),
  }),
  z.object({
    action: z.literal("enable-all"),
    slot: z.string(),
  }),
]);

/**
 * POST { action: "set", slot, userId, enabled }  -> switch one participant
 *   ON:  removes a manual OFF; for the attendance category without attendance
 *        it also records a manual ON.
 *   OFF: removes a manual ON and records a manual OFF.
 * POST { action: "enable-all", slot } -> undo every manual OFF for the slot
 *   (people waiting for attendance stay off).
 */
export async function POST(req: Request) {
  if (!(await getAdminSession())) return json({ error: "Unauthorized" }, 401);
  const ctErr = requireJson(req);
  if (ctErr) return ctErr;

  const parsed = postSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success || !isSlot(parsed.data.slot)) {
    return json({ error: "Invalid request" }, 400);
  }
  const body = parsed.data;
  const d = await db();
  await ensureAccessIndexes(d);
  const blocks = d.collection<MealBlockDoc>(MEAL_BLOCKS);
  const allows = d.collection<MealAllowDoc>(MEAL_ALLOWS);

  if (body.action === "enable-all") {
    const { deletedCount } = await blocks.deleteMany({ slot: body.slot });
    await logAdmin(d, req, "Undid manual offs", `${body.slot}, ${deletedCount} people`);
    return json({ ok: true, enabled: deletedCount });
  }

  const user = await d
    .collection<UserDoc>("users")
    .findOne({ _id: body.userId }, { projection: { name: 1, foodSlots: 1, PIDs: 1 } });
  if (!user) return json({ error: "Participant not found" }, 404);
  if (!user.foodSlots?.includes(body.slot)) {
    return json({ error: "Participant is not registered for this meal" }, 400);
  }

  const { slot, userId } = body;
  if (body.enabled) {
    await blocks.deleteOne({ _id: blockId(slot, userId) });
    const gate = await getGateCategory(d);
    if (isGated(user.PIDs, gate) && (await accessFor(d, user, slot, gate)) !== "on") {
      await allows.updateOne(
        { _id: allowId(slot, userId) },
        { $setOnInsert: { userId, slot, allowedAt: new Date() } },
        { upsert: true },
      );
    }
  } else {
    await allows.deleteOne({ _id: allowId(slot, userId) });
    await blocks.updateOne(
      { _id: blockId(slot, userId) },
      { $setOnInsert: { userId, slot, blockedAt: new Date() } },
      { upsert: true },
    );
  }
  await logAdmin(
    d,
    req,
    body.enabled ? "Turned meal on" : "Turned meal off",
    `${user.name}, ${slot}`,
  );
  const now = await accessFor(d, user, slot);
  return json({ ok: true, userId, slot, enabled: now === "on", state: now });
}
