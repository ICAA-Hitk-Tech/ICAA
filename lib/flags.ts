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

/** Drive file id of the proceedings, once they are uploaded and certificates are released. */
export async function proceedingsFileId(): Promise<string | null> {
  const s = await (await db())
    .collection<SettingsDoc>("settings")
    .findOne({ _id: "flags" });
  return (s?.certificatesReleased && s.proceedings?.fileId) || null;
}

/** The meal being served now, or null while the admin has every meal switched off. */
export async function getActiveMealSlot(): Promise<string | null> {
  const s = await (await db())
    .collection<SettingsDoc>("settings")
    .findOne({ _id: "flags" });
  const slot = s?.activeMealSlot;
  return slot && SLOT_IDS.includes(slot) ? slot : null;
}
