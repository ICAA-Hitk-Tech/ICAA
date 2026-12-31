import { MEAL_SLOTS } from "@/constants/2027/mealSlots";

/** Shared display helpers for the admin dashboard. */

export const SLOT_LABELS: Record<string, string> = {
  D1_LUNCH: "Day 1 · Lunch",
  D2_LUNCH: "Day 2 · Lunch",
  D2_DINNER: "Day 2 · Banquet Dinner",
  D3_LUNCH: "Day 3 · Lunch",
};

export const slotLabel = (id: string) =>
  SLOT_LABELS[id] ?? MEAL_SLOTS.find((s) => s.id === id)?.label ?? id;

/** "D2_DINNER" -> "D2 Dinner" (fits in one line on phones) */
export const slotShort = (id: string) =>
  id.replace(/_(\w)(\w*)/, (_m, a: string, b: string) => ` ${a}${b.toLowerCase()}`);

export const REASON_LABELS: Record<string, string> = {
  ALREADY_CLAIMED: "DUPLICATE",
  NOT_ELIGIBLE: "NOT ELIGIBLE",
  MEAL_OFF: "MEALS OFF",
  MEAL_CHANGED: "MEAL CHANGED",
  BAD_SLOT: "BAD SLOT",
  BLOCKED: "TURNED OFF",
  NO_ATTENDANCE: "NO ATTENDANCE",
  INVALID: "INVALID CODE",
  PRESENT: "PRESENT",
  ALREADY_PRESENT: "ALREADY PRESENT",
  NOT_GATED: "NOT IN CATEGORY",
  NO_MEAL_DAY: "NO MEAL THAT DAY",
  NO_GATE: "GATE OFF",
  BAD_DAY: "BAD DAY",
  UNDONE: "UNDONE",
};

/** "D2_DINNER" -> "D2" */
export const slotDay = (slot: string) => slot.split("_")[0];

/** "D2" -> "Day 2" */
export const dayLabel = (day: string) => day.replace(/^D(\d+)$/, "Day $1");

/** HH:MM in IST */
export const time = (iso?: string) =>
  iso
    ? new Date(iso).toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
        timeZone: "Asia/Kolkata",
      })
    : "—";

/** "14 Dec" in IST */
export const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "Asia/Kolkata",
  });
