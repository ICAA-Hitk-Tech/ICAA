/** Meal scanning at the counter: the volunteer scanner API. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  NOT_A_USER,
  P,
  adminCookie,
  call,
  closeDb,
  get,
  post,
  resetParticipants,
  scan,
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
  vol = await volunteerCookie("e2e-counter-a");
  vol2 = await volunteerCookie("e2e-counter-b");
  await setGate(admin, null);
  await setActiveSlot(admin, "D1_LUNCH");
});
beforeEach(async () => resetParticipants(await testDb()));
afterAll(closeDb);

describe("scanning a badge", () => {
  it("serves an eligible participant once", async () => {
    const r = await scan(vol, P.att._id, "D1_LUNCH");
    expect(r.body).toEqual({ status: "OK", name: P.att.name });
    const claim = await (await testDb()).collection("meal_claims").findOne({ userId: P.att._id, slot: "D1_LUNCH" });
    expect(claim?.claimedBy).toBe("e2e-counter-a");
  });

  it("a second scan, even by another volunteer, is a duplicate with who/when", async () => {
    await scan(vol, P.att._id, "D1_LUNCH");
    const r = await scan(vol2, P.att._id, "D1_LUNCH");
    expect(r.body.status).toBe("ALREADY_CLAIMED");
    expect(r.body.by).toBe("e2e-counter-a");
    expect(new Date(r.body.at).getTime()).toBeLessThanOrEqual(Date.now());
  });

  it("serving one meal does not use up another", async () => {
    await scan(vol, P.att._id, "D1_LUNCH");
    expect((await scan(vol, P.att._id, "D2_LUNCH")).body.status).toBe("OK");
    expect((await scan(vol, P.att._id, "D2_DINNER")).body.status).toBe("OK");
  });

  it("refuses a meal the participant did not register for", async () => {
    expect((await scan(vol, P.d1Only._id, "D2_LUNCH")).body).toEqual({ status: "NOT_ELIGIBLE", name: P.d1Only.name });
  });

  it("10 simultaneous scans of one badge serve exactly one meal", async () => {
    const results = await Promise.all(
      Array.from({ length: 10 }, (_, i) => scan(i % 2 ? vol : vol2, P.race._id, "D1_LUNCH")),
    );
    const statuses = results.map((r) => r.body.status);
    expect(statuses.filter((s) => s === "OK")).toHaveLength(1);
    expect(statuses.filter((s) => s === "ALREADY_CLAIMED")).toHaveLength(9);
    expect(await (await testDb()).collection("meal_claims").countDocuments({ userId: P.race._id })).toBe(1);
  });

  it.each([
    ["unknown participant", NOT_A_USER, "D1_LUNCH", "INVALID"],
    ["garbage id", "not-a-real-code", "D1_LUNCH", "INVALID"],
    ["upper-case id", P.att._id.toUpperCase(), "D1_LUNCH", "INVALID"],
    ["unknown meal", P.att._id, "D4_BRUNCH", "BAD_SLOT"],
    ["empty id", "", "D1_LUNCH", "INVALID"],
  ])("%s → %s", async (_label, id, slot, status) => {
    expect((await scan(vol, id, slot)).body.status).toBe(status);
  });

  it("a malformed body is INVALID, not a crash", async () => {
    expect((await post("/api/admin/scan", vol, { slot: "D1_LUNCH" })).body.status).toBe("INVALID");
    expect((await call("POST", "/api/admin/scan", { cookie: vol, raw: "{not json" })).body.status).toBe("INVALID");
    expect((await post("/api/admin/scan", vol, { id: 42, slot: "D1_LUNCH" })).body.status).toBe("INVALID");
  });

  it("requires a JSON content type", async () => {
    const r = await call("POST", "/api/admin/scan", { cookie: vol, raw: "id=x", contentType: "text/plain" });
    expect(r.status).toBe(415);
  });

  it("every attempt is written to the audit trail, including refusals", async () => {
    await scan(vol, P.att._id, "D1_LUNCH");
    await scan(vol, P.att._id, "D1_LUNCH");
    await scan(vol, P.d1Only._id, "D3_LUNCH");
    const rows = await (await testDb())
      .collection("scan_log")
      .find({ volunteer: "e2e-counter-a", userId: { $in: [P.att._id, P.d1Only._id] } })
      .sort({ claimedAt: -1 })
      .limit(3)
      .toArray();
    expect(rows.map((r) => r.status).sort()).toEqual(["ALREADY_CLAIMED", "NOT_ELIGIBLE", "OK"]);
    expect(rows.every((r) => r.kind === "meal")).toBe(true);
  });

  it("an invalid code is logged with only a short prefix of what was scanned", async () => {
    await scan(vol, "zzzz-secret-looking-text", "D1_LUNCH");
    const row = await (await testDb())
      .collection("scan_log")
      .findOne({ volunteer: "e2e-counter-a", status: "INVALID" }, { sort: { claimedAt: -1 } });
    expect(row?.rawIdPrefix).toBe("zzzz");
  });
});

describe("volunteer headcount", () => {
  it("counts served and remaining for the slot and follows scans", async () => {
    const before = (await get("/api/scan/stats?slot=D1_LUNCH", vol)).body;
    await scan(vol, P.att._id, "D1_LUNCH");
    const after = (await get("/api/scan/stats?slot=D1_LUNCH", vol)).body;
    expect(after.claimed).toBe(before.claimed + 1);
    expect(after.remaining).toBe(before.remaining - 1);
    expect(after.eligible).toBe(before.eligible);
    expect(after.activeSlot).toBe("D1_LUNCH");
  });

  it("an unknown slot falls back to the live slot", async () => {
    expect((await get("/api/scan/stats?slot=NOPE", vol)).body.slot).toBe("D1_LUNCH");
  });
});

describe("volunteer search", () => {
  it("finds by name and PID, case-insensitive", async () => {
    const byName = (await get("/api/admin/search?q=e2e%20sunil", vol)).body;
    expect(byName.map((u: { id: string }) => u.id)).toContain(P.spk._id);
    const byPid = (await get("/api/admin/search?q=ICAA27_KNS_902", vol)).body;
    expect(byPid).toHaveLength(1);
    expect(byPid[0]).toMatchObject({ id: P.spk._id, roles: "Keynote Speaker", primaryPid: "ICAA27_KNS_902" });
  });

  it("shows what was already claimed", async () => {
    await scan(vol, P.att._id, "D1_LUNCH");
    const [u] = (await get("/api/admin/search?q=ICAA27_GPC_901", vol)).body;
    expect(u.claimedSlots).toEqual(["D1_LUNCH"]);
  });

  it("treats regex characters literally (no crash, no wildcard)", async () => {
    const r = await get(`/api/admin/search?q=${encodeURIComponent("O'Neil (Dr.) [Test]+")}`, vol);
    expect(r.status).toBe(200);
    expect(r.body.map((u: { id: string }) => u.id)).toEqual([P.odd._id]);
    expect((await get(`/api/admin/search?q=${encodeURIComponent(".*")}`, vol)).body).toEqual([]);
  });

  it("needs at least 2 characters", async () => {
    expect((await get("/api/admin/search?q=a", vol)).status).toBe(400);
    expect((await get("/api/admin/search?q=%20%20", vol)).status).toBe(400);
  });
});

describe("undo a claim (master-key admin only)", () => {
  it("is refused for volunteers and without a session", async () => {
    await scan(vol, P.att._id, "D1_LUNCH");
    expect((await post("/api/admin/undo", vol, { key: P.att._id, slot: "D1_LUNCH" })).status).toBe(401);
    expect((await post("/api/admin/undo", undefined, { key: P.att._id, slot: "D1_LUNCH" })).status).toBe(401);
    expect(await (await testDb()).collection("meal_claims").countDocuments({ userId: P.att._id })).toBe(1);
  });

  it("the admin can undo by id or PID, and the meal can be served again", async () => {
    await scan(vol, P.att._id, "D1_LUNCH");
    const r = await post("/api/admin/undo", admin, { key: "ICAA27_GPC_901", slot: "D1_LUNCH" });
    expect(r.body).toEqual({ ok: true, name: P.att.name });
    const log = await (await testDb()).collection("scan_log").findOne({ userId: P.att._id, status: "UNDONE" });
    expect(log?.volunteer).toBe("admin");
    expect((await scan(vol, P.att._id, "D1_LUNCH")).body.status).toBe("OK");
    expect((await post("/api/admin/undo", admin, { key: "nobody", slot: "D1_LUNCH" })).status).toBe(404);
    expect((await post("/api/admin/undo", admin, { slot: "D1_LUNCH" })).status).toBe(400);
  });
});
