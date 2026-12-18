import { z } from "zod";
import { getSession } from "@/lib/auth";
import {
  db,
  type AttendanceDoc,
  type ScanLogDoc,
  type UserDoc,
} from "@/lib/db";
import { json, requireJson } from "@/lib/http";
import { ID_RE } from "@/lib/ids";
import { getActiveMealSlot } from "@/lib/flags";
import {
  ATTENDANCE,
  DAY_IDS,
  attendanceDay,
  attendanceId,
  categoryPidRegex,
  dayLabel,
  daySlots,
  ensureAccessIndexes,
  getGateCategory,
  isDay,
  isGated,
} from "@/lib/mealAccess";
import { CATEGORIES } from "@/constants/2027/categories";
import type { AttendanceInfo, AttendanceResult } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/attendance  (volunteer session)
 * Which category needs attendance, for which day, and how many are present.
 */
export async function GET() {
  if (!(await getSession())) return json({ error: "Unauthorized" }, 401);

  const d = await db();
  const [category, activeSlot] = await Promise.all([
    getGateCategory(d),
    getActiveMealSlot(),
  ]);
  const day = attendanceDay(activeSlot);

  let expected = 0;
  let present = 0;
  if (category) {
    const ids = (
      await d
        .collection<UserDoc>("users")
        .find(
          { PIDs: categoryPidRegex(category), foodSlots: { $in: daySlots(day) } },
          { projection: { _id: 1 } },
        )
        .toArray()
    ).map((u) => u._id);
    expected = ids.length;
    present = await d
      .collection<AttendanceDoc>(ATTENDANCE)
      .countDocuments({ day, userId: { $in: ids } });
  }

  const info: AttendanceInfo = {
    category,
    role: category ? CATEGORIES[category].role : null,
    day,
    dayLabel: dayLabel(day),
    expected,
    present,
  };
  return json(info);
}

const bodySchema = z.object({
  id: z.string(),
  day: z.string().optional(),
});

/**
 * POST /api/attendance { id, day? }  (volunteer session)
 * Marks a participant of the attendance category present for the day
 * (default: today's conference day, else the active slot's day). Their meals
 * for that day switch on automatically.
 */
export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return json({ error: "Unauthorized" }, 401);
  const ctErr = requireJson(req);
  if (ctErr) return ctErr;

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  const d = await db();
  await ensureAccessIndexes(d);

  const reply = async (r: AttendanceResult, userId = "", rawId = "") => {
    await d.collection<ScanLogDoc>("scan_log").insertOne({
      claimedAt: new Date(),
      volunteer: session.name,
      slot: r.day ?? "—",
      status: r.status,
      kind: "attendance",
      userId,
      ...(r.status === "INVALID" && rawId ? { rawIdPrefix: rawId.slice(0, 4) } : {}),
    });
    return json(r);
  };

  if (!parsed.success) return reply({ status: "INVALID" });
  const { id } = parsed.data;

  const day = parsed.data.day ?? attendanceDay(await getActiveMealSlot());
  if (!isDay(day)) return reply({ status: "BAD_DAY" });

  const category = await getGateCategory(d);
  if (!ID_RE.test(id)) return reply({ status: "INVALID", day }, "", id);

  const user = await d
    .collection<UserDoc>("users")
    .findOne({ _id: id }, { projection: { name: 1, PIDs: 1, foodSlots: 1 } });
  if (!user) return reply({ status: "INVALID", day }, "", id);

  if (!category) return reply({ status: "NO_GATE", name: user.name, day }, user._id);
  if (!isGated(user.PIDs, category))
    return reply({ status: "NOT_GATED", name: user.name, day }, user._id);

  // Attendance only opens that day's meals: with none registered there is
  // nothing to open, so don't record them as present.
  const slots = user.foodSlots ?? [];
  if (!daySlots(day).some((s) => slots.includes(s))) {
    const mealDays = DAY_IDS.filter((dd) => daySlots(dd).some((s) => slots.includes(s)));
    return reply({ status: "NO_MEAL_DAY", name: user.name, day, mealDays }, user._id);
  }

  const col = d.collection<AttendanceDoc>(ATTENDANCE);
  const _id = attendanceId(day, user._id);
  let inserted = false;
  try {
    const res = await col.updateOne(
      { _id },
      {
        $setOnInsert: {
          userId: user._id,
          day,
          markedAt: new Date(),
          markedBy: session.name,
        },
      },
      { upsert: true },
    );
    inserted = res.upsertedCount > 0;
  } catch (e) {
    // Two volunteers scanning the same person at the same moment
    if ((e as { code?: number })?.code !== 11000) throw e;
  }
  if (!inserted) {
    const prev = await col.findOne({ _id });
    return reply(
      {
        status: "ALREADY_PRESENT",
        name: user.name,
        day,
        at: prev?.markedAt.toISOString(),
        by: prev?.markedBy,
      },
      user._id,
    );
  }
  return reply({ status: "PRESENT", name: user.name, day }, user._id);
}
