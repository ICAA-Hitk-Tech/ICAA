/** Lost card: gives a participant a new secret code and moves everything
 *  recorded under the old one to it. All of their old cards stop working. */
import type { Collection, Db, MongoClient } from "mongodb";
import { newId } from "./ids";
import { ATTENDANCE, MEAL_ALLOWS, MEAL_BLOCKS } from "./mealAccess";
import type { ClaimDoc, ScanLogDoc, UserDoc } from "./types";

/** Records whose _id is "<slot or day>:<userId>" */
type KeyedDoc = { _id: string; userId: string };

/** Returns the new code, or null if the old one does not exist. */
export async function reissueCode(
  client: MongoClient,
  d: Db,
  oldId: string,
): Promise<string | null> {
  const users = d.collection<UserDoc>("users");
  const nid = newId();
  const session = client.startSession();

  try {
    // All or nothing: a failure part-way leaves the old card working
    return await session.withTransaction(async () => {
      const user = await users.findOne({ _id: oldId }, { session });
      if (!user) return null;

      await users.deleteOne({ _id: oldId }, { session });
      await users.insertOne({ ...user, _id: nid }, { session });

      const move = { $set: { userId: nid } };
      await d
        .collection<ClaimDoc>("meal_claims")
        .updateMany({ userId: oldId }, move, { session });
      await d
        .collection<ScanLogDoc>("scan_log")
        .updateMany({ userId: oldId }, move, { session });

      // An _id cannot be changed, so these are written again under the new code
      for (const name of [MEAL_BLOCKS, MEAL_ALLOWS, ATTENDANCE]) {
        const col: Collection<KeyedDoc> = d.collection<KeyedDoc>(name);
        const docs = await col.find({ userId: oldId }, { session }).toArray();
        if (docs.length === 0) continue;
        await col.insertMany(
          docs.map((doc) => ({
            ...doc,
            _id: `${doc._id.split(":")[0]}:${nid}`,
            userId: nid,
          })),
          { session },
        );
        await col.deleteMany({ userId: oldId }, { session });
      }

      return nid;
    });
  } finally {
    await session.endSession();
  }
}
