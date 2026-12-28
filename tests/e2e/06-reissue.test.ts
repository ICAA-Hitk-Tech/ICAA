/** Lost card: everything recorded must follow the participant to the new code. */
import { MongoClient, type Db } from "mongodb";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { reissueCode } from "@/lib/reissue";
import { NOT_A_USER, P, env, resetParticipants } from "./helpers";

type Keyed = { _id: string; userId: string };
const old = P.autSpk;
const now = new Date();

let client: MongoClient;
let d: Db;
let nid: string | null = null;
let scansBefore = 0; // other test files scan this person too

beforeAll(async () => {
  client = await new MongoClient(env.MONGODB_URI).connect();
  d = client.db(env.MONGODB_DB);
  await resetParticipants(d);

  await d.collection("meal_claims").insertOne({ userId: old._id, slot: "D1_LUNCH", claimedAt: now, claimedBy: "e2e-reissue" });
  await d.collection("scan_log").insertOne({ userId: old._id, slot: "D1_LUNCH", status: "OK", claimedAt: now, volunteer: "e2e-reissue" });
  await d.collection<Keyed>("meal_blocks").insertOne({ _id: `D3_LUNCH:${old._id}`, userId: old._id, slot: "D3_LUNCH" } as Keyed);
  await d.collection<Keyed>("meal_allows").insertOne({ _id: `D2_LUNCH:${old._id}`, userId: old._id, slot: "D2_LUNCH" } as Keyed);
  await d.collection<Keyed>("attendance").insertOne({ _id: `D1:${old._id}`, userId: old._id, day: "D1", markedAt: now, markedBy: "e2e-reissue" } as Keyed);

  scansBefore = await d.collection("scan_log").countDocuments({ userId: old._id });
  nid = await reissueCode(client, d, old._id);
});

afterAll(async () => {
  // The new code is random, so the shared clean-up would not find it
  if (nid) {
    for (const c of ["meal_claims", "meal_blocks", "meal_allows", "attendance", "scan_log"])
      await d.collection(c).deleteMany({ userId: nid });
    await d.collection<{ _id: string }>("users").deleteOne({ _id: nid });
  }
  await client?.close();
});

describe("reissuing a lost card", () => {
  it("gives the same person a new code and retires the old one", async () => {
    expect(nid).toMatch(/^[a-f0-9]{32}$/);
    const users = d.collection<{ _id: string }>("users");
    expect(await users.findOne({ _id: old._id })).toBeNull();
    expect(await users.findOne({ _id: nid! })).toMatchObject({ name: old.name, PIDs: [...old.PIDs], foodSlots: [...old.foodSlots] });
  });

  it("moves meals served and scan history", async () => {
    expect(scansBefore).toBeGreaterThan(0);
    for (const [c, n] of [["meal_claims", 1], ["scan_log", scansBefore]] as const) {
      expect(await d.collection(c).countDocuments({ userId: nid }), c).toBe(n);
      expect(await d.collection(c).countDocuments({ userId: old._id }), c).toBe(0);
    }
  });

  it("moves attendance and manual switches, details included", async () => {
    const find = (c: string, k: string) => d.collection<Keyed>(c).findOne({ _id: `${k}:${nid}` });
    expect(await find("meal_blocks", "D3_LUNCH")).toMatchObject({ userId: nid, slot: "D3_LUNCH" });
    expect(await find("meal_allows", "D2_LUNCH")).toMatchObject({ userId: nid, slot: "D2_LUNCH" });
    expect(await find("attendance", "D1")).toMatchObject({ userId: nid, day: "D1", markedBy: "e2e-reissue" });
    for (const c of ["meal_blocks", "meal_allows", "attendance"])
      expect(await d.collection(c).countDocuments({ userId: old._id }), c).toBe(0);
  });

  it("does nothing for an unknown code", async () => {
    expect(await reissueCode(client, d, NOT_A_USER)).toBeNull();
  });
});
