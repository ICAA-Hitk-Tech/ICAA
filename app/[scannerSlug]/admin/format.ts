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
  WRONG_TIME: "WRONG TIME",
  BAD_SLOT: "BAD SLOT",
  BLOCKED: "TURNED OFF",
  INVALID: "INVALID CODE",
};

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
