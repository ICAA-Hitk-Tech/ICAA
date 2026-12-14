/** Per-participant meal access switches (admin-controlled extra gate).
 *
 *  Everyone registered for a slot (users.foodSlots) is ON by default.
 *  Switching someone OFF stores a record in `meal_blocks`; switching them
 *  back ON deletes it. The scanner refuses OFF participants with BLOCKED. */
export const MEAL_BLOCKS = "meal_blocks";

export const blockId = (slot: string, userId: string) => `${slot}:${userId}`;
