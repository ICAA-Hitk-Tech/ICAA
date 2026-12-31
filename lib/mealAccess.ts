/** Who may eat which meal: the rules shared by the scanner, stats and admin.
 *
 *  1. Registered for the slot (users.foodSlots) is the starting point.
 *  2. Manual OFF (`meal_blocks`) always wins: the admin switched them off.
 *  3. Attendance gate: the admin may pick ONE category (settings
 *     `flags.attendanceCategory`). Anyone holding that category (in any of
 *     their PIDs) is OFF for a day's meals until a volunteer marks them
 *     present that day (`attendance`), or the admin switches them on by
 *     hand (`meal_allows`).
 *  4. Everyone else registered is ON.
 */
import type { Db } from "mongodb";
import { MEAL_SLOTS, SLOT_IDS } from "@/constants/2027/mealSlots";
import {
  CATEGORIES,
  PID_PREFIX,
  type CategoryCode,
} from "@/constants/2027/categories";
import { userCategories } from "./ids";
import type {
  AttendanceDoc,
  MealAllowDoc,
  MealBlockDoc,
  SettingsDoc,
} from "./types";

export const MEAL_BLOCKS = "meal_blocks";
export const MEAL_ALLOWS = "meal_allows";
export const ATTENDANCE = "attendance";

export const blockId = (slot: string, userId: string) => `${slot}:${userId}`;
export const allowId = blockId;
export const attendanceId = (day: string, userId: string) => `${day}:${userId}`;

/* ── Conference days ─────────────────────────────────────────────── */

/** "D2_DINNER" -> "D2" */
export const slotDay = (slot: string) => slot.split("_")[0];

/** Distinct days in slot order, e.g. ["D1", "D2", "D3"] */
export const DAY_IDS = [...new Set(SLOT_IDS.map(slotDay))];

export const isDay = (d: unknown): d is string =>
  typeof d === "string" && DAY_IDS.includes(d);

export const daySlots = (day: string) =>
  SLOT_IDS.filter((s) => slotDay(s) === day);

/** "D2" -> "Day 2" */
export const dayLabel = (day: string) => day.replace(/^D(\d+)$/, "Day $1");

const istDate = (d: Date) =>
  new Date(d.getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);

/** The conference day whose meals fall on today's date (IST), if any. */
export function dayForDate(now: Date = new Date()): string | null {
  const today = istDate(now);
  const slot = MEAL_SLOTS.find((s) => s.date === today);
  return slot ? slotDay(slot.id) : null;
}

/** Day used for attendance: today's conference day, else the live meal's day, else the first. */
export function attendanceDay(activeSlot: string | null, now = new Date()): string {
  return dayForDate(now) ?? slotDay(activeSlot ?? SLOT_IDS[0]);
}

/* ── Gate category ───────────────────────────────────────────────── */

export const isCategory = (c: unknown): c is CategoryCode =>
  typeof c === "string" && c in CATEGORIES;

export async function getGateCategory(d: Db): Promise<CategoryCode | null> {
  const s = await d
    .collection<SettingsDoc>("settings")
    .findOne({ _id: "flags" }, { projection: { attendanceCategory: 1 } });
  return isCategory(s?.attendanceCategory) ? s.attendanceCategory : null;
}

/** Mongo filter part matching users who hold the category in any PID. */
export const categoryPidRegex = (cat: string) =>
  new RegExp(`^${PID_PREFIX}_${cat}_\\d{3}$`);

export const isGated = (pids: string[] | undefined, cat: string | null) =>
  !!cat && (userCategories(pids ?? []) as string[]).includes(cat);

/* ── Access for one participant ──────────────────────────────────── */

export type AccessState = "on" | "blocked" | "absent";

/** Access for a participant already known to be registered for `slot`. */
export async function accessFor(
  d: Db,
  user: { _id: string; PIDs?: string[] },
  slot: string,
  cat?: CategoryCode | null,
): Promise<AccessState> {
  const blocked = await d
    .collection<MealBlockDoc>(MEAL_BLOCKS)
    .countDocuments({ _id: blockId(slot, user._id) }, { limit: 1 });
  if (blocked) return "blocked";

  const gate = cat === undefined ? await getGateCategory(d) : cat;
  if (!isGated(user.PIDs, gate)) return "on";

  const [present, allowed] = await Promise.all([
    d
      .collection<AttendanceDoc>(ATTENDANCE)
      .countDocuments({ _id: attendanceId(slotDay(slot), user._id) }, { limit: 1 }),
    d
      .collection<MealAllowDoc>(MEAL_ALLOWS)
      .countDocuments({ _id: allowId(slot, user._id) }, { limit: 1 }),
  ]);
  return present || allowed ? "on" : "absent";
}

/* ── Who is off for a whole slot ─────────────────────────────────── */

export interface SlotOff {
  /** Switched off by the admin */
  blocked: Set<string>;
  /** In the gate category and not marked present (and not allowed by hand) */
  absent: Set<string>;
  /** Everyone in the gate category registered for the slot */
  gated: Set<string>;
  /** Gated participants marked present for the slot's day */
  present: Set<string>;
  category: CategoryCode | null;
}

/** Off-lists for a slot, among participants registered for it. */
export async function offForSlot(d: Db, slot: string): Promise<SlotOff> {
  const category = await getGateCategory(d);
  const blocked = new Set(
    (
      await d
        .collection<MealBlockDoc>(MEAL_BLOCKS)
        .find({ slot }, { projection: { userId: 1 } })
        .toArray()
    ).map((b) => b.userId),
  );
  const out: SlotOff = {
    blocked,
    absent: new Set(),
    gated: new Set(),
    present: new Set(),
    category,
  };
  if (!category) return out;

  const day = slotDay(slot);
  const [gatedUsers, presentDocs, allowDocs] = await Promise.all([
    d
      .collection<{ _id: string }>("users")
      .find(
        { foodSlots: slot, PIDs: categoryPidRegex(category) },
        { projection: { _id: 1 } },
      )
      .toArray(),
    d
      .collection<AttendanceDoc>(ATTENDANCE)
      .find({ day }, { projection: { userId: 1 } })
      .toArray(),
    d
      .collection<MealAllowDoc>(MEAL_ALLOWS)
      .find({ slot }, { projection: { userId: 1 } })
      .toArray(),
  ]);
  const presentAll = new Set(presentDocs.map((a) => a.userId));
  const allowed = new Set(allowDocs.map((a) => a.userId));
  for (const { _id } of gatedUsers) {
    out.gated.add(_id);
    if (presentAll.has(_id)) out.present.add(_id);
    if (!blocked.has(_id) && !presentAll.has(_id) && !allowed.has(_id))
      out.absent.add(_id);
  }
  return out;
}

/** All participants currently off for the slot (manual or attendance). */
export const offIds = (o: SlotOff) => new Set([...o.blocked, ...o.absent]);

/* ── Indexes (created once per server process) ───────────────────── */

let indexesReady: Promise<unknown> | null = null;
export function ensureAccessIndexes(d: Db) {
  indexesReady ??= Promise.all([
    d.collection(MEAL_BLOCKS).createIndex({ slot: 1 }),
    d.collection(MEAL_BLOCKS).createIndex({ userId: 1 }),
    d.collection(MEAL_ALLOWS).createIndex({ slot: 1 }),
    d.collection(MEAL_ALLOWS).createIndex({ userId: 1 }),
    d.collection(ATTENDANCE).createIndex({ day: 1 }),
    d.collection(ATTENDANCE).createIndex({ userId: 1 }),
  ]).catch(() => (indexesReady = null));
  return indexesReady;
}
