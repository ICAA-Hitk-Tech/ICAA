import { type NextRequest } from "next/server";
import {
  db,
  type UserDoc,
  type ClaimDoc,
  type MealBlockDoc,
  type MealAllowDoc,
  type AttendanceDoc,
} from "@/lib/db";
import {
  ATTENDANCE,
  MEAL_ALLOWS,
  MEAL_BLOCKS,
  getGateCategory,
  isGated,
  slotDay,
} from "@/lib/mealAccess";
import { getSession } from "@/lib/auth";
import { json } from "@/lib/http";
import { parsePid } from "@/lib/ids";
import { CATEGORIES, PID_PREFIX } from "@/constants/2027/categories";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return json({ error: "Unauthorized" }, 401);

  const q = req.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) {
    return json({ error: "Query must be at least 2 characters" }, 400);
  }

  const d = await db();
  const users = d.collection<UserDoc>("users");
  const claims = d.collection<ClaimDoc>("meal_claims");
  const blocks = d.collection<MealBlockDoc>(MEAL_BLOCKS);
  const allows = d.collection<MealAllowDoc>(MEAL_ALLOWS);
  const attendance = d.collection<AttendanceDoc>(ATTENDANCE);
  const gate = await getGateCategory(d);

  const rx = new RegExp(esc(q), "i");
  const matchedUsers = await users
    .find({ $or: [{ name: rx }, { PIDs: rx }] })
    .limit(20)
    .toArray();

  const results = await Promise.all(
    matchedUsers.map(async (u) => {
      const userClaims = await claims.find({ userId: u._id }).toArray();
      const claimedSlots = userClaims.map((c) => c.slot);
      const blockedSlots = (
        await blocks.find({ userId: u._id }, { projection: { slot: 1 } }).toArray()
      ).map((b) => b.slot);
      const gated = isGated(u.PIDs, gate);
      let presentDays: string[] = [];
      let absentSlots: string[] = [];
      if (gated) {
        presentDays = (
          await attendance.find({ userId: u._id }, { projection: { day: 1 } }).toArray()
        ).map((a) => a.day);
        const allowed = (
          await allows.find({ userId: u._id }, { projection: { slot: 1 } }).toArray()
        ).map((a) => a.slot);
        absentSlots = (u.foodSlots ?? []).filter(
          (s) =>
            !blockedSlots.includes(s) &&
            !allowed.includes(s) &&
            !presentDays.includes(slotDay(s)),
        );
      }
      const roles = [
        ...new Set(
          u.PIDs.map((pid) => parsePid(pid, PID_PREFIX))
            .filter(Boolean)
            .map((p) => CATEGORIES[p!.cat].role),
        ),
      ].join("; ");

      return {
        id: u._id,
        name: u.name,
        primaryPid: u.PIDs[0] ?? "",
        roles,
        foodSlots: u.foodSlots,
        claimedSlots,
        blockedSlots,
        absentSlots,
        gated,
        presentDays,
      };
    }),
  );

  return json(results);
}
