/**
 * Runs once before / after the whole e2e suite:
 *  - checks the app is running
 *  - remembers the settings (live slot, certificates, attendance gate)
 *  - inserts the test participants
 *  - afterwards removes every test record and puts the settings back
 */
import {
  ALL_TEST_USERS,
  BASE,
  cleanTestData,
  closeDb,
  env,
  testDb,
} from "./helpers";

export default async function setup() {
  if (!env.AUTH_SECRET || !env.MONGODB_URI)
    throw new Error("e2e: AUTH_SECRET and MONGODB_URI must be set in .env");

  try {
    await fetch(`${BASE}/api/admin/auth`);
  } catch {
    throw new Error(`e2e: the app is not running at ${BASE}. Start it with "npm run dev" first.`);
  }

  const d = await testDb();
  const settings = await d.collection<{ _id: string }>("settings").findOne({ _id: "flags" });

  await cleanTestData(d);
  // "One meal per person": npm run seed makes this rule, but a wiped database has none
  await d.collection("meal_claims").createIndex({ userId: 1, slot: 1 }, { unique: true });
  await d
    .collection<{ _id: string }>("users")
    .insertMany(ALL_TEST_USERS.map((u) => ({ ...u, PIDs: [...u.PIDs], foodSlots: [...u.foodSlots], createdAt: new Date() })));
  await closeDb();

  return async () => {
    const db2 = await testDb();
    await cleanTestData(db2);
    // Put the settings back exactly as they were
    const flags = db2.collection<{ _id: string }>("settings");
    if (settings) await flags.replaceOne({ _id: "flags" }, settings, { upsert: true });
    else await flags.deleteOne({ _id: "flags" });
    await closeDb();
  };
}
