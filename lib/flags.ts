import { db, type SettingsDoc } from "./db";
import { SLOT_IDS } from "@/constants/2027/mealSlots";

export async function certificatesReleased(): Promise<boolean> {
  const s = await (await db())
    .collection<SettingsDoc>("settings")
    .findOne({ _id: "flags" });
  return Boolean(s?.certificatesReleased);
}

/** Is "Member Login" shown in the public footer? */
export async function adminLinkVisible(): Promise<boolean> {
  const s = await (await db())
    .collection<SettingsDoc>("settings")
    .findOne({ _id: "flags" });
  return s?.adminLinkVisible === true;
}

/** The meal being served now, or null while the admin has every meal switched off. */
export async function getActiveMealSlot(): Promise<string | null> {
  const s = await (await db())
    .collection<SettingsDoc>("settings")
    .findOne({ _id: "flags" });
  const slot = s?.activeMealSlot;
  return slot && SLOT_IDS.includes(slot) ? slot : null;
}
