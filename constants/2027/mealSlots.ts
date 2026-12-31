export interface MealSlot {
  id: string;
  label: string;
  date: string; // conference day (IST), used to pick the day for attendance
}

// Assumption: Day 1 and Day 3 have one meal (lunch); Day 2 has lunch and dinner.
// Edit ids, labels and dates to match the real catering plan BEFORE seeding.
// Scanning has no fixed hours: the admin switches a meal on and off in the dashboard.
export const MEAL_SLOTS: MealSlot[] = [
  { id: "D1_LUNCH", label: "Day 1 · Lunch", date: "2027-01-06" },
  { id: "D2_LUNCH", label: "Day 2 · Lunch", date: "2027-01-07" },
  { id: "D2_DINNER", label: "Day 2 · Dinner", date: "2027-01-07" },
  { id: "D3_LUNCH", label: "Day 3 · Lunch", date: "2027-01-08" },
];

export const SLOT_IDS = MEAL_SLOTS.map((s) => s.id);
