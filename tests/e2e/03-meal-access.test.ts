/** Admin "Meal Access" switches: the manual extra gate. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  NOT_A_USER,
  P,
  accessRow,
  adminCookie,
  call,
  closeDb,
  get,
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

beforeAll(async () => {
  admin = await adminCookie();
  vol = await volunteerCookie("e2e-access");
  await setGate(admin, null);
  await setActiveSlot(admin, "D1_LUNCH");
});
beforeEach(async () => resetParticipants(await testDb()));
afterAll(closeDb);

describe("switching one participant off and on", () => {
  it("everyone registered starts ON", async () => {
    const row = await accessRow(admin, "D1_LUNCH", P.att._id);
    expect(row).toMatchObject({ enabled: true, served: false, gated: false });
    expect(row.reason).toBeUndefined();
  });

  it("OFF: the scanner refuses, the row shows off, counts move", async () => {
    const before = (await get("/api/admin/meal-access?slot=D1_LUNCH", admin)).body;
    const r = await setAccess(admin, "D1_LUNCH", P.att._id, false);
    expect(r.body).toMatchObject({ ok: true, enabled: false, state: "blocked" });

    expect((await scan(vol, P.att._id, "D1_LUNCH")).body.status).toBe("BLOCKED");
    expect(await accessRow(admin, "D1_LUNCH", P.att._id)).toMatchObject({ enabled: false, reason: "blocked" });

    const after = (await get("/api/admin/meal-access?slot=D1_LUNCH", admin)).body;
    expect(after.off).toBe(before.off + 1);
    expect(after.on).toBe(before.on - 1);
    expect(after.blocked).toBe(before.blocked + 1);
  });

  it("only that meal is affected", async () => {
    await setAccess(admin, "D1_LUNCH", P.att._id, false);
    for (const slot of ["D2_LUNCH", "D2_DINNER", "D3_LUNCH"])
      expect((await scan(vol, P.att._id, slot)).body.status, slot).toBe("OK");
  });

  it("ON again: served normally", async () => {
    await setAccess(admin, "D1_LUNCH", P.att._id, false);
    await setAccess(admin, "D1_LUNCH", P.att._id, true);
    expect((await scan(vol, P.att._id, "D1_LUNCH")).body.status).toBe("OK");
  });

  it("switching off twice or on twice is harmless", async () => {
    await setAccess(admin, "D1_LUNCH", P.att._id, false);
    expect((await setAccess(admin, "D1_LUNCH", P.att._id, false)).status).toBe(200);
    expect(await (await testDb()).collection("meal_blocks").countDocuments({ userId: P.att._id })).toBe(1);
    await setAccess(admin, "D1_LUNCH", P.att._id, true);
    expect((await setAccess(admin, "D1_LUNCH", P.att._id, true)).status).toBe(200);
    expect(await (await testDb()).collection("meal_blocks").countDocuments({ userId: P.att._id })).toBe(0);
  });

  it("switching off someone already served keeps the record but blocks a repeat", async () => {
    await scan(vol, P.att._id, "D1_LUNCH");
    await setAccess(admin, "D1_LUNCH", P.att._id, false);
    expect(await accessRow(admin, "D1_LUNCH", P.att._id)).toMatchObject({ served: true, enabled: false });
    expect((await scan(vol, P.att._id, "D1_LUNCH")).body.status).toBe("BLOCKED");
  });

  it("volunteer search shows the meal as turned off", async () => {
    await setAccess(admin, "D2_LUNCH", P.att._id, false);
    const [u] = (await get("/api/admin/search?q=ICAA27_GPC_901", vol)).body;
    expect(u.blockedSlots).toEqual(["D2_LUNCH"]);
  });
});

describe("refusing bad requests", () => {
  it.each([
    ["unknown participant", { action: "set", slot: "D1_LUNCH", userId: NOT_A_USER, enabled: false }, 404],
    ["not registered for that meal", { action: "set", slot: "D2_LUNCH", userId: P.d1Only._id, enabled: false }, 400],
    ["unknown slot", { action: "set", slot: "D9", userId: P.att._id, enabled: false }, 400],
    ["enabled not a boolean", { action: "set", slot: "D1_LUNCH", userId: P.att._id, enabled: "no" }, 400],
    ["unknown action", { action: "nuke", slot: "D1_LUNCH" }, 400],
  ])("%s → %s", async (_l, body, code) => {
    expect((await post("/api/admin/meal-access", admin, body)).status).toBe(code);
  });

  it("malformed JSON → 400, wrong content type → 415", async () => {
    expect((await call("POST", "/api/admin/meal-access", { cookie: admin, raw: "{" })).status).toBe(400);
    expect((await call("POST", "/api/admin/meal-access", { cookie: admin, raw: "x", contentType: "text/plain" })).status).toBe(415);
  });

  it("GET needs a valid slot", async () => {
    expect((await get("/api/admin/meal-access", admin)).status).toBe(400);
    expect((await get("/api/admin/meal-access?slot=lunch", admin)).status).toBe(400);
  });
});

describe("listing, search and paging", () => {
  it("filters On / Off and searches by name or PID", async () => {
    await setAccess(admin, "D1_LUNCH", P.att._id, false);
    const off = (await get("/api/admin/meal-access?slot=D1_LUNCH&state=off&q=E2E", admin)).body;
    expect(off.items.map((i: { userId: string }) => i.userId)).toEqual([P.att._id]);
    const on = (await get("/api/admin/meal-access?slot=D1_LUNCH&state=on&q=E2E", admin)).body;
    expect(on.items.map((i: { userId: string }) => i.userId)).not.toContain(P.att._id);
    const pid = (await get("/api/admin/meal-access?slot=D1_LUNCH&q=ICAA27_VLT_907", admin)).body;
    expect(pid.items).toHaveLength(1);
  });

  it("search treats regex characters literally", async () => {
    const r = await get(`/api/admin/meal-access?slot=D1_LUNCH&q=${encodeURIComponent("(Dr.) [Test]+")}`, admin);
    expect(r.body.items.map((i: { userId: string }) => i.userId)).toEqual([P.odd._id]);
  });

  it("pages of 50 cover everyone exactly once, in name order", async () => {
    const first = (await get("/api/admin/meal-access?slot=D1_LUNCH", admin)).body;
    const seen: string[] = [];
    const names: string[] = [];
    for (let page = 1; page <= Math.ceil(first.matched / first.pageSize); page++) {
      const r = (await get(`/api/admin/meal-access?slot=D1_LUNCH&page=${page}`, admin)).body;
      expect(r.items.length).toBeLessThanOrEqual(50);
      for (const i of r.items) {
        seen.push(i.userId);
        names.push(i.name);
      }
    }
    expect(seen).toHaveLength(first.matched);
    expect(new Set(seen).size).toBe(first.matched);
    expect(names).toEqual([...names].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)));
  });

  it("odd page numbers do not break it", async () => {
    for (const p of ["0", "-3", "abc", "999999"]) {
      expect((await get(`/api/admin/meal-access?slot=D1_LUNCH&page=${p}`, admin)).status, p).toBe(200);
    }
  });
});

describe("undo manual offs", () => {
  it("turns every manual OFF for the slot back ON, and only that slot", async () => {
    await setAccess(admin, "D1_LUNCH", P.att._id, false);
    await setAccess(admin, "D1_LUNCH", P.vlt._id, false);
    await setAccess(admin, "D2_LUNCH", P.att._id, false);
    const r = await post("/api/admin/meal-access", admin, { action: "enable-all", slot: "D1_LUNCH" });
    expect(r.body.enabled).toBeGreaterThanOrEqual(2);
    expect((await scan(vol, P.att._id, "D1_LUNCH")).body.status).toBe("OK");
    expect((await scan(vol, P.att._id, "D2_LUNCH")).body.status).toBe("BLOCKED");
  });
});
