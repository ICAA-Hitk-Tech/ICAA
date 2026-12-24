/** Attendance gate: one category's meals need attendance that day. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  NOT_A_USER,
  P,
  accessRow,
  adminCookie,
  call,
  closeDb,
  get,
  mark,
  post,
  resetParticipants,
  scan,
  setAccess,
  setActiveSlot,
  setGate,
  testDb,
  volunteerCookie,
} from "./helpers";

let admin: string;
let vol: string;
let vol2: string;

beforeAll(async () => {
  admin = await adminCookie();
  vol = await volunteerCookie("e2e-gate-a");
  vol2 = await volunteerCookie("e2e-gate-b");
});
beforeEach(async () => {
  await resetParticipants(await testDb());
  await setGate(admin, "KNS");
  await setActiveSlot(admin, "D1_LUNCH");
});
afterAll(async () => {
  await setGate(admin, null);
  await closeDb();
});

describe("setting the gate category", () => {
  it("is stored and reported to admin and volunteers", async () => {
    const stats = (await get("/api/admin/stats", admin)).body;
    expect(stats.attendance).toMatchObject({ category: "KNS", role: "Keynote Speaker" });
    expect(Object.keys(stats.attendance.days)).toEqual(["D1", "D2", "D3"]);
    const info = (await get("/api/attendance", vol)).body;
    expect(info).toMatchObject({ category: "KNS", role: "Keynote Speaker", day: "D1", dayLabel: "Day 1" });
  });

  it("rejects unknown categories, accepts null to switch off", async () => {
    expect((await post("/api/admin/stats", admin, { action: "set-attendance-category", category: "XYZ" })).status).toBe(400);
    expect((await post("/api/admin/stats", admin, { action: "set-attendance-category", category: 5 })).status).toBe(400);
    expect((await post("/api/admin/stats", admin, { action: "set-attendance-category", category: null })).status).toBe(200);
    expect((await get("/api/admin/stats", admin)).body.attendance).toBeNull();
    expect((await get("/api/attendance", vol)).body.category).toBeNull();
  });
});

describe("default: the category is OFF for meals", () => {
  it("a speaker is refused with NO_ATTENDANCE for every meal", async () => {
    for (const slot of ["D1_LUNCH", "D2_LUNCH", "D2_DINNER", "D3_LUNCH"])
      expect((await scan(vol, P.spk._id, slot)).body, slot).toEqual({ status: "NO_ATTENDANCE", name: P.spk.name });
  });

  it("someone who is also a speaker (second PID) is gated too", async () => {
    expect((await scan(vol, P.autSpk._id, "D1_LUNCH")).body.status).toBe("NO_ATTENDANCE");
  });

  it("other categories are not affected", async () => {
    expect((await scan(vol, P.att._id, "D1_LUNCH")).body.status).toBe("OK");
    expect((await scan(vol, P.vlt._id, "D1_LUNCH")).body.status).toBe("OK");
  });

  it("Meal Access shows them off, waiting for attendance", async () => {
    const row = await accessRow(admin, "D1_LUNCH", P.spk._id);
    expect(row).toMatchObject({ enabled: false, reason: "absent", gated: true, present: false });
    const page = (await get("/api/admin/meal-access?slot=D1_LUNCH&state=off&q=E2E", admin)).body;
    expect(page.items.map((i: { userId: string }) => i.userId).sort()).toEqual([P.autSpk._id, P.spk._id].sort());
  });

  it("the roster marks them absent and expected counts exclude them", async () => {
    const stats = (await get("/api/admin/stats", admin)).body;
    const r = stats.roster.D1_LUNCH.find((x: { userId: string }) => x.userId === P.spk._id);
    expect(r).toMatchObject({ absent: true, blocked: false, served: false });
    await setGate(admin, null);
    const open = (await get("/api/admin/stats", admin)).body;
    expect(open.eligiblePerSlot.D1_LUNCH - stats.eligiblePerSlot.D1_LUNCH).toBeGreaterThanOrEqual(2);
  });

  it("volunteer search shows 'no attendance' for their meals", async () => {
    const [u] = (await get("/api/admin/search?q=ICAA27_KNS_902", vol)).body;
    expect(u).toMatchObject({ gated: true, presentDays: [] });
    expect(u.absentSlots.sort()).toEqual(["D1_LUNCH", "D2_DINNER", "D2_LUNCH", "D3_LUNCH"]);
  });
});

describe("marking attendance", () => {
  it("present → that day's meals switch on automatically", async () => {
    const r = await mark(vol, P.spk._id);
    expect(r.body).toEqual({ status: "PRESENT", name: P.spk.name, day: "D1" });
    expect((await scan(vol, P.spk._id, "D1_LUNCH")).body.status).toBe("OK");
    expect(await accessRow(admin, "D1_LUNCH", P.spk._id)).toMatchObject({ present: true, served: true });
  });

  it("…but only that day: other days stay off", async () => {
    await mark(vol, P.spk._id, "D1");
    for (const slot of ["D2_LUNCH", "D2_DINNER", "D3_LUNCH"])
      expect((await scan(vol, P.spk._id, slot)).body.status, slot).toBe("NO_ATTENDANCE");
  });

  it("day 2 attendance opens both day 2 meals", async () => {
    await mark(vol, P.spk._id, "D2");
    expect((await scan(vol, P.spk._id, "D2_LUNCH")).body.status).toBe("OK");
    expect((await scan(vol, P.spk._id, "D2_DINNER")).body.status).toBe("OK");
    expect((await scan(vol, P.spk._id, "D1_LUNCH")).body.status).toBe("NO_ATTENDANCE");
  });

  it("the default day follows the live meal", async () => {
    await setActiveSlot(admin, "D2_DINNER");
    expect((await get("/api/attendance", vol)).body.day).toBe("D2");
    expect((await mark(vol, P.spk._id)).body.day).toBe("D2");
  });

  it("marking twice says who marked first and when", async () => {
    await mark(vol, P.spk._id, "D1");
    const r = await mark(vol2, P.spk._id, "D1");
    expect(r.body).toMatchObject({ status: "ALREADY_PRESENT", by: "e2e-gate-a", day: "D1" });
    expect(r.body.at).toBeTruthy();
  });

  it("10 simultaneous marks record attendance exactly once", async () => {
    const rs = await Promise.all(Array.from({ length: 10 }, (_, i) => mark(i % 2 ? vol : vol2, P.spk._id, "D3")));
    const st = rs.map((r) => r.body.status);
    expect(st.filter((s) => s === "PRESENT")).toHaveLength(1);
    expect(st.filter((s) => s === "ALREADY_PRESENT")).toHaveLength(9);
    expect(await (await testDb()).collection("attendance").countDocuments({ userId: P.spk._id })).toBe(1);
  });

  it("people outside the category: nothing to mark, nothing recorded", async () => {
    expect((await mark(vol, P.att._id)).body).toMatchObject({ status: "NOT_GATED", name: P.att.name });
    expect(await (await testDb()).collection("attendance").countDocuments({ userId: P.att._id })).toBe(0);
  });

  it("with the gate off, marking is refused", async () => {
    await setGate(admin, null);
    expect((await mark(vol, P.spk._id)).body.status).toBe("NO_GATE");
  });

  it.each([
    ["unknown participant", NOT_A_USER, undefined, "INVALID"],
    ["garbage id", "hello", undefined, "INVALID"],
    ["unknown day", "__spk__", "D7", "BAD_DAY"],
    ["meal id instead of day", "__spk__", "D1_LUNCH", "BAD_DAY"],
  ])("%s → %s", async (_l, id, day, status) => {
    const r = await mark(vol, id === "__spk__" ? P.spk._id : id, day);
    expect(r.body.status).toBe(status);
  });

  it("malformed body → INVALID; wrong content type → 415", async () => {
    expect((await post("/api/attendance", vol, { nope: 1 })).body.status).toBe("INVALID");
    expect((await call("POST", "/api/attendance", { cookie: vol, raw: "{" })).body.status).toBe("INVALID");
    expect((await call("POST", "/api/attendance", { cookie: vol, raw: "x", contentType: "text/plain" })).status).toBe(415);
  });

  it("no meal that day: attendance is refused and nothing is recorded", async () => {
    // Rina (KNS) only has Day 2 meals, like Imran Qureshi on staging
    const r = await mark(vol, P.spkD2._id, "D1");
    expect(r.body).toEqual({ status: "NO_MEAL_DAY", name: P.spkD2.name, day: "D1", mealDays: ["D2"] });
    expect(await (await testDb()).collection("attendance").countDocuments({ userId: P.spkD2._id })).toBe(0);
    expect((await scan(vol, P.spkD2._id, "D1_LUNCH")).body.status).toBe("NOT_ELIGIBLE");
    expect((await scan(vol, P.spkD2._id, "D2_LUNCH")).body.status).toBe("NO_ATTENDANCE");
  });

  it("…the refusal is in the audit trail as a denied attendance scan", async () => {
    await mark(vol, P.spkD2._id, "D3");
    const logs = (await get("/api/admin/logs?result=attendance&q=ICAA27_KNS_906", admin)).body;
    expect(logs.items[0]).toMatchObject({ kind: "attendance", reason: "NO_MEAL_DAY", success: false, slot: "D3" });
  });

  it("…and the same person is marked normally on a day they do have meals", async () => {
    expect((await mark(vol, P.spkD2._id, "D2")).body.status).toBe("PRESENT");
    expect((await scan(vol, P.spkD2._id, "D2_DINNER")).body.status).toBe("OK");
  });

  it("someone in the category with no meals at all gets 'no meal' every day", async () => {
    const d = await testDb();
    await d.collection<{ _id: string }>("users").updateOne({ _id: P.spkD2._id }, { $set: { foodSlots: [] } });
    try {
      for (const day of ["D1", "D2", "D3"]) {
        const r = await mark(vol, P.spkD2._id, day);
        expect(r.body, day).toMatchObject({ status: "NO_MEAL_DAY", mealDays: [] });
      }
    } finally {
      await d.collection<{ _id: string }>("users").updateOne({ _id: P.spkD2._id }, { $set: { foodSlots: P.spkD2.foodSlots } });
    }
  });

  it("search shows the day's meal situation for the Mark present button", async () => {
    const [u] = (await get("/api/admin/search?q=ICAA27_KNS_906", vol)).body;
    expect(u).toMatchObject({ gated: true, foodSlots: ["D2_LUNCH", "D2_DINNER"] });
  });

  it("counts: expected and present per day for admin and volunteers", async () => {
    const before = (await get("/api/attendance", vol)).body;
    await mark(vol, P.spk._id, "D1");
    await mark(vol, P.autSpk._id, "D1");
    const after = (await get("/api/attendance", vol)).body;
    expect(after.present).toBe(before.present + 2);
    expect(after.expected).toBe(before.expected);
    const days = (await get("/api/admin/stats", admin)).body.attendance.days;
    expect(days.D1.present).toBe(after.present);
    expect(days.D1.expected).toBe(after.expected);
    // spkD2 is only expected on day 2
    expect(days.D2.expected).toBeGreaterThanOrEqual(days.D1.expected - 0);
  });

  it("is written to the audit trail as attendance", async () => {
    await mark(vol, P.spk._id, "D1");
    const logs = (await get("/api/admin/logs?result=attendance&q=ICAA27_KNS_902", admin)).body;
    expect(logs.items[0]).toMatchObject({ kind: "attendance", reason: "PRESENT", success: true, slot: "D1", volunteer: "e2e-gate-a" });
    expect(logs.counts.present).toBeGreaterThanOrEqual(1);
  });
});

describe("admin override on top of the gate", () => {
  it("admin can switch an absent speaker ON by hand (no attendance)", async () => {
    const r = await setAccess(admin, "D1_LUNCH", P.spk._id, true);
    expect(r.body).toMatchObject({ enabled: true, state: "on" });
    expect((await scan(vol, P.spk._id, "D1_LUNCH")).body.status).toBe("OK");
    // only that meal
    expect((await scan(vol, P.spk._id, "D2_LUNCH")).body.status).toBe("NO_ATTENDANCE");
  });

  it("admin can switch a present speaker OFF; ON again restores", async () => {
    await mark(vol, P.spk._id, "D1");
    expect((await setAccess(admin, "D1_LUNCH", P.spk._id, false)).body.state).toBe("blocked");
    expect((await scan(vol, P.spk._id, "D1_LUNCH")).body.status).toBe("BLOCKED");
    expect((await setAccess(admin, "D1_LUNCH", P.spk._id, true)).body.state).toBe("on");
    expect((await scan(vol, P.spk._id, "D1_LUNCH")).body.status).toBe("OK");
  });

  it("manual ON then OFF leaves the speaker off (no stale manual ON)", async () => {
    await setAccess(admin, "D1_LUNCH", P.spk._id, true);
    await setAccess(admin, "D1_LUNCH", P.spk._id, false);
    expect((await scan(vol, P.spk._id, "D1_LUNCH")).body.status).toBe("BLOCKED");
    expect(await (await testDb()).collection("meal_allows").countDocuments({ userId: P.spk._id })).toBe(0);
  });

  it("'undo manual offs' does not open meals waiting for attendance", async () => {
    await setAccess(admin, "D1_LUNCH", P.att._id, false);
    await post("/api/admin/meal-access", admin, { action: "enable-all", slot: "D1_LUNCH" });
    expect((await scan(vol, P.att._id, "D1_LUNCH")).body.status).toBe("OK");
    expect((await scan(vol, P.spk._id, "D1_LUNCH")).body.status).toBe("NO_ATTENDANCE");
  });
});

describe("changing or removing the gate", () => {
  it("gate off: the category is back to normal", async () => {
    await setGate(admin, null);
    expect((await scan(vol, P.spk._id, "D1_LUNCH")).body.status).toBe("OK");
  });

  it("switching the gate to another category moves who is gated", async () => {
    await setGate(admin, "VLT");
    expect((await scan(vol, P.spk._id, "D1_LUNCH")).body.status).toBe("OK");
    expect((await scan(vol, P.vlt._id, "D1_LUNCH")).body.status).toBe("NO_ATTENDANCE");
  });

  it("attendance marked earlier still counts if the gate comes back", async () => {
    await mark(vol, P.spk._id, "D1");
    await setGate(admin, null);
    await setGate(admin, "KNS");
    expect((await scan(vol, P.spk._id, "D1_LUNCH")).body.status).toBe("OK");
  });

  it("a manual OFF still wins when the gate is removed", async () => {
    await setAccess(admin, "D1_LUNCH", P.spk._id, false);
    await setGate(admin, null);
    expect((await scan(vol, P.spk._id, "D1_LUNCH")).body.status).toBe("BLOCKED");
  });
});
