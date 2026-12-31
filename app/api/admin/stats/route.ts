import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { logAdmin } from "@/lib/adminLog";
import { volunteerStatus } from "@/lib/volunteers";
import { parsePid, userCategories } from "@/lib/ids";
import { CATEGORIES } from "@/constants/2027/categories";
import type { RosterEntry, VolunteerDoc } from "@/lib/types";
import {
  ATTENDANCE,
  DAY_IDS,
  daySlots,
  offForSlot,
  type SlotOff,
} from "@/lib/mealAccess";
import { SLOT_IDS } from "@/constants/2027/mealSlots";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const isAuth = await getAdminSession();
  if (!isAuth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = await getDb();

  // 1. Participant count
  const allUsers = await db
    .collection("users")
    .find({}, { projection: { name: 1, PIDs: 1, foodSlots: 1 } })
    .toArray();
  const totalUsers = allUsers.length;

  // 2. Headcount per category (derived from primary PID prefix/category)
  const categoryCounts: Record<string, number> = {};
  for (const u of allUsers) {
    const primaryPid = u.PIDs?.[0];
    const parsed = primaryPid ? parsePid(primaryPid) : null;
    const cat = parsed?.cat && CATEGORIES[parsed.cat] ? parsed.cat : "OTHER";
    categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
  }

  // 3. Claims per slot (Collection is 'meal_claims')
  const slotCountsRaw = await db
    .collection("meal_claims")
    .aggregate([{ $group: { _id: "$slot", count: { $sum: 1 } } }])
    .toArray();
  const slotCounts: Record<string, number> = {};
  for (const s of slotCountsRaw) {
    if (s._id) slotCounts[s._id] = s.count;
  }

  // 4. Who is off per slot: switched off by hand, or awaiting attendance
  const offBySlot: Record<string, SlotOff> = Object.fromEntries(
    await Promise.all(
      SLOT_IDS.map(async (slot) => [slot, await offForSlot(db, slot)] as const),
    ),
  );
  const isOff = (slot: string, id: string) =>
    offBySlot[slot].blocked.has(id) || offBySlot[slot].absent.has(id);

  // 6. Settings (certificate release status & active meal slot)
  const settingsDoc = await db
    .collection<{ _id: string; certificatesReleased?: boolean; activeMealSlot?: string | null; attendanceCategory?: string | null; adminLinkVisible?: boolean }>("settings")
    .findOne({ _id: "flags" });
  const certificatesReleased = Boolean(settingsDoc?.certificatesReleased);
  const adminLinkVisible = settingsDoc?.adminLinkVisible === true;
  const activeMealSlot = settingsDoc?.activeMealSlot ?? null;

  // 7. Attendance gate summary per day
  const gateCategory = offBySlot[SLOT_IDS[0]].category;
  const attendanceDays: Record<string, { expected: number; present: number }> = {};
  if (gateCategory) {
    const marks = await db
      .collection(ATTENDANCE)
      .find({}, { projection: { day: 1, userId: 1 } })
      .toArray();
    for (const day of DAY_IDS) {
      // Count only people currently in the category (the gate may have changed)
      const expected = new Set(daySlots(day).flatMap((s) => [...offBySlot[s].gated]));
      const present = marks.filter((m) => m.day === day && expected.has(m.userId)).length;
      attendanceDays[day] = { expected: expected.size, present };
    }
  }

  // 8. Volunteers list
  const volunteers = (
    await db.collection<VolunteerDoc>("volunteers").find().sort({ name: 1 }).toArray()
  ).map((v) => ({
    // Only these: password and invite hashes never leave the server
    _id: String(v._id),
    name: v.name,
    status: volunteerStatus(v),
  }));

  // 9. Per-slot roster: eligible participants + their claim status
  const allClaims = await db
    .collection("meal_claims")
    .find({}, { projection: { userId: 1, slot: 1, claimedAt: 1, claimedBy: 1, volunteer: 1 } })
    .toArray();
  // Build set of claimed userId per slot
  const claimsBySlot: Record<string, Map<string, { claimedAt: Date; claimedBy: string }>> = {};
  for (const slot of ["D1_LUNCH", "D2_LUNCH", "D2_DINNER", "D3_LUNCH"]) {
    claimsBySlot[slot] = new Map();
  }
  for (const claim of allClaims) {
    const slot = claim.slot as string;
    if (claimsBySlot[slot]) {
      claimsBySlot[slot].set(String(claim.userId), {
        claimedAt: claim.claimedAt,
        claimedBy: claim.claimedBy || claim.volunteer || "unknown",
      });
    }
  }

  const roster: Record<string, RosterEntry[]> = {};
  for (const slot of ["D1_LUNCH", "D2_LUNCH", "D2_DINNER", "D3_LUNCH"]) {
    const eligible = allUsers.filter((u) => (u.foodSlots ?? []).includes(slot));
    roster[slot] = eligible.map((u) => {
      const claim = claimsBySlot[slot].get(String(u._id));
      return {
        userId: String(u._id),
        name: u.name,
        primaryPid: u.PIDs?.[0] || "",
        categories: userCategories(u.PIDs),
        served: Boolean(claim),
        blocked: offBySlot[slot].blocked.has(String(u._id)),
        absent: offBySlot[slot].absent.has(String(u._id)),
        claimedAt: claim?.claimedAt instanceof Date ? claim.claimedAt.toISOString() : claim?.claimedAt ? new Date(claim.claimedAt).toISOString() : undefined,
        claimedBy: claim?.claimedBy,
      };
    }).sort((a, b) => a.name.localeCompare(b.name));
  }

  // 10. Eligible per slot: registered, minus those switched off who were
  //     not already served (so served never exceeds eligible)
  const eligiblePerSlot: Record<string, number> = {};
  for (const slot of SLOT_IDS) {
    eligiblePerSlot[slot] = roster[slot].filter(
      (r) => r.served || !isOff(slot, r.userId),
    ).length;
  }

  return NextResponse.json({
    attendance: gateCategory
      ? {
          category: gateCategory,
          role: CATEGORIES[gateCategory].role,
          days: attendanceDays,
        }
      : null,
    totalUsers,
    categoryCounts,
    slotCounts,
    eligiblePerSlot,
    certificatesReleased,
    adminLinkVisible,
    activeMealSlot,
    volunteers,
    roster,
  });
}

// POST: dashboard settings (volunteers are in ../volunteers)
export async function POST(req: NextRequest) {
  const isAuth = await getAdminSession();
  if (!isAuth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = await getDb();
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  if (body.action === "toggle-certificates") {
    const currentState = Boolean(body.released);
    await db
      .collection<{ _id: string; certificatesReleased?: boolean; updatedAt?: Date }>("settings")
      .updateOne(
        { _id: "flags" },
        { $set: { certificatesReleased: currentState, updatedAt: new Date() } },
        { upsert: true },
      );
    await logAdmin(db, req, currentState ? "Released certificates" : "Locked certificates");
    return NextResponse.json({ ok: true, certificatesReleased: currentState });
  }

  if (body.action === "set-admin-link") {
    const { visible } = body;
    if (typeof visible !== "boolean") {
      return NextResponse.json({ error: "Invalid value" }, { status: 400 });
    }
    await db
      .collection<{ _id: string; adminLinkVisible?: boolean; updatedAt?: Date }>("settings")
      .updateOne(
        { _id: "flags" },
        { $set: { adminLinkVisible: visible, updatedAt: new Date() } },
        { upsert: true },
      );
    await logAdmin(db, req, visible ? "Showed Member Login" : "Hid Member Login");
    return NextResponse.json({ ok: true, adminLinkVisible: visible });
  }

  if (body.action === "set-active-slot") {
    const { slot } = body; // null = every meal off
    if (slot !== null && !(typeof slot === "string" && SLOT_IDS.includes(slot))) {
      return NextResponse.json({ error: "Invalid slot" }, { status: 400 });
    }
    await db
      .collection<{ _id: string; activeMealSlot?: string | null; updatedAt?: Date }>("settings")
      .updateOne(
        { _id: "flags" },
        { $set: { activeMealSlot: slot, updatedAt: new Date() } },
        { upsert: true },
      );
    if (slot) await logAdmin(db, req, "Switched meal on", slot);
    else await logAdmin(db, req, "Switched all meals off");
    return NextResponse.json({ ok: true, activeMealSlot: slot });
  }

  if (body.action === "set-attendance-category") {
    const { category } = body;
    if (category !== null && !(typeof category === "string" && category in CATEGORIES)) {
      return NextResponse.json({ error: "Invalid category" }, { status: 400 });
    }
    await db
      .collection<{ _id: string; attendanceCategory?: string | null; updatedAt?: Date }>("settings")
      .updateOne(
        { _id: "flags" },
        { $set: { attendanceCategory: category, updatedAt: new Date() } },
        { upsert: true },
      );
    await logAdmin(db, req, "Set attendance gate", category ?? "Off");
    return NextResponse.json({ ok: true, attendanceCategory: category });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
