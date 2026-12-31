import { type NextRequest } from "next/server";
import { db, type UserDoc, type ClaimDoc } from "@/lib/db";
import { offForSlot, offIds } from "@/lib/mealAccess";
import { getSession } from "@/lib/auth";
import { json } from "@/lib/http";
import { MEAL_SLOTS } from "@/constants/2027/mealSlots";
import { getActiveMealSlot } from "@/lib/flags";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  // Uses volunteer session (icaa_vol cookie), NOT admin session
  const session = await getSession();
  if (!session) return json({ error: "Unauthorized" }, 401);

  const activeSlot = await getActiveMealSlot();
  const querySlot = req.nextUrl.searchParams.get("slot");
  const slot = querySlot && MEAL_SLOTS.some((s) => s.id === querySlot)
    ? querySlot
    : activeSlot;

  if (!slot) return json({ slot, activeSlot, eligible: 0, claimed: 0, remaining: 0 });

  const d = await db();
  const users = d.collection<UserDoc>("users");
  const claims = d.collection<ClaimDoc>("meal_claims");

  // Participants switched off (by hand or awaiting attendance) are not
  // expected at the counter, unless they were already served.
  const off = [...offIds(await offForSlot(d, slot))];
  const [registered, offNotServed, claimed] = await Promise.all([
    users.countDocuments({ foodSlots: slot }),
    off.length
      ? users.countDocuments({ _id: { $in: off }, foodSlots: slot })
      : 0,
    claims.countDocuments({ slot }),
  ]);
  const offServed = off.length
    ? await claims.countDocuments({ slot, userId: { $in: off } })
    : 0;
  const eligible = Math.max(0, registered - offNotServed + offServed);
  const remaining = Math.max(0, eligible - claimed);

  return json({ slot, activeSlot, eligible, claimed, remaining });
}
