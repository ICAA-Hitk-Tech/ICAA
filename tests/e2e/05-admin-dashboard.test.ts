/* eslint-disable @typescript-eslint/no-explicit-any -- API responses are checked field by field */
/** Admin dashboard data: stats, settings, CSV export, audit log. */
import { inflateRawSync } from "node:zlib";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  BASE,
  P,
  adminCookie,
  call,
  closeDb,
  env,
  get,
  mark,
  post,
  resetParticipants,
  scan,
  setAccess,
  rawScan,
  setActiveSlot,
  setGate,
  testDb,
  volunteerCookie,
} from "./helpers";

let admin: string;
let vol: string;

beforeAll(async () => {
  admin = await adminCookie();
  vol = await volunteerCookie("e2e-dash");
  await setGate(admin, null);
  await setActiveSlot(admin, "D1_LUNCH");
});
beforeEach(async () => resetParticipants(await testDb()));
afterAll(closeDb);

describe("stats", () => {
  it("has the shape the dashboard expects", async () => {
    const s = (await get("/api/admin/stats", admin)).body;
    for (const k of ["totalUsers", "categoryCounts", "slotCounts", "eligiblePerSlot", "certificatesReleased", "activeMealSlot", "volunteers", "roster", "attendance"])
      expect(s, k).toHaveProperty(k);
    expect(Object.keys(s.roster).sort()).toEqual(["D1_LUNCH", "D2_DINNER", "D2_LUNCH", "D3_LUNCH"]);
    expect(s).not.toHaveProperty("recentLogs"); // moved to /api/admin/logs
  });

  it("totals match the database", async () => {
    const d = await testDb();
    const s = (await get("/api/admin/stats", admin)).body;
    expect(s.totalUsers).toBe(await d.collection("users").countDocuments());
    // Everyone who holds the role, also as a second one
    for (const cat of ["AUT", "ORG", "KNS"])
      expect(s.categoryCounts[cat], cat).toBe(await d.collection("users").countDocuments({ PIDs: { $regex: `_${cat}_` } }));
    for (const slot of ["D1_LUNCH", "D2_LUNCH"])
      expect(s.slotCounts[slot] ?? 0, slot).toBe(await d.collection("meal_claims").countDocuments({ slot }));
  });

  it("a scan shows up as served in the roster and counts", async () => {
    const before = (await get("/api/admin/stats", admin)).body;
    await scan(vol, P.att._id, "D1_LUNCH");
    const after = (await get("/api/admin/stats", admin)).body;
    expect((after.slotCounts.D1_LUNCH ?? 0) - (before.slotCounts.D1_LUNCH ?? 0)).toBe(1);
    const row = after.roster.D1_LUNCH.find((r: { userId: string }) => r.userId === P.att._id);
    expect(row).toMatchObject({ served: true, claimedBy: "e2e-dash", categories: ["GPC"] });
  });

  it("roster lists only people registered for the slot, with all categories", async () => {
    const s = (await get("/api/admin/stats", admin)).body;
    expect(s.roster.D2_LUNCH.some((r: { userId: string }) => r.userId === P.d1Only._id)).toBe(false);
    const both = s.roster.D1_LUNCH.find((r: { userId: string }) => r.userId === P.autSpk._id);
    expect(both.categories).toEqual(["AUT", "KNS"]);
  });

  it("served never exceeds expected, even when served people are switched off", async () => {
    await scan(vol, P.att._id, "D1_LUNCH");
    await setAccess(admin, "D1_LUNCH", P.att._id, false);
    const s = (await get("/api/admin/stats", admin)).body;
    expect(s.slotCounts.D1_LUNCH).toBeLessThanOrEqual(s.eligiblePerSlot.D1_LUNCH);
    const v = (await get("/api/scan/stats?slot=D1_LUNCH", vol)).body;
    expect(v.claimed).toBeLessThanOrEqual(v.eligible);
    expect(v.remaining).toBeGreaterThanOrEqual(0);
  });

  it("switched-off people leave the expected count (admin and volunteer agree)", async () => {
    const a1 = (await get("/api/admin/stats", admin)).body.eligiblePerSlot.D2_LUNCH;
    const v1 = (await get("/api/scan/stats?slot=D2_LUNCH", vol)).body.eligible;
    expect(v1).toBe(a1);
    await setAccess(admin, "D2_LUNCH", P.vlt._id, false);
    expect((await get("/api/admin/stats", admin)).body.eligiblePerSlot.D2_LUNCH).toBe(a1 - 1);
    expect((await get("/api/scan/stats?slot=D2_LUNCH", vol)).body.eligible).toBe(v1 - 1);
  });

  it("malformed admin POST bodies are 400, not a server error", async () => {
    expect((await call("POST", "/api/admin/stats", { cookie: admin, raw: "{oops" })).status).toBe(400);
    expect((await post("/api/admin/stats", admin, { action: "explode" })).status).toBe(400);
  });
});

describe("settings", () => {
  it("all meals off: every scan is refused until one is switched on", async () => {
    await setActiveSlot(admin, null);
    expect((await get("/api/admin/stats", admin)).body.activeMealSlot).toBeNull();
    expect((await get("/api/scan/stats", vol)).body).toEqual({ slot: null, activeSlot: null, eligible: 0, claimed: 0, remaining: 0 });
    // Also from a phone that still shows the old meal
    for (const slot of [null, "D1_LUNCH", "D2_DINNER"])
      expect((await rawScan(vol, P.att._id, slot)).body.status, String(slot)).toBe("MEAL_OFF");
    await setActiveSlot(admin, "D1_LUNCH");
    expect((await rawScan(vol, P.att._id, "D1_LUNCH")).body.status).toBe("OK");
  });

  it("a phone that still has the previous meal records nothing", async () => {
    await setActiveSlot(admin, "D2_LUNCH");
    expect((await rawScan(vol, P.att._id, "D1_LUNCH")).body.status).toBe("MEAL_CHANGED");
    expect((await rawScan(vol, P.att._id, "D2_LUNCH")).body.status).toBe("OK");
    await setActiveSlot(admin, "D1_LUNCH");
  });

  it("refuses an unknown meal", async () => {
    for (const slot of ["D9_LUNCH", "", undefined, 1])
      expect((await post("/api/admin/stats", admin, { action: "set-active-slot", slot })).status).toBe(400);
  });

  it("set the live meal; volunteers follow it", async () => {
    await setActiveSlot(admin, "D3_LUNCH");
    expect((await get("/api/admin/stats", admin)).body.activeMealSlot).toBe("D3_LUNCH");
    expect((await get("/api/scan/stats", vol)).body.activeSlot).toBe("D3_LUNCH");
    await setActiveSlot(admin, "D1_LUNCH");
  });

  it("refuses an unknown live meal", async () => {
    expect((await post("/api/admin/stats", admin, { action: "set-active-slot", slot: "BRUNCH" })).status).toBe(400);
    expect((await post("/api/admin/stats", admin, { action: "set-active-slot" })).status).toBe(400);
  });

  it("Member Login gives out the staff address only while switched on", async () => {
    const original = (await get("/api/admin/stats", admin)).body.adminLinkVisible;
    for (const v of [true, false, original]) {
      const r = await post("/api/admin/stats", admin, { action: "set-admin-link", visible: v });
      expect(r.body.adminLinkVisible).toBe(v);
      expect((await get("/api/member-link")).body).toEqual({
        href: v ? `/${encodeURIComponent(env.SCANNER_SLUG)}` : null,
      });
    }
    expect((await post("/api/admin/stats", admin, { action: "set-admin-link", visible: "yes" })).status).toBe(400);
  });

  it("release and lock certificates", async () => {
    const original = (await get("/api/admin/stats", admin)).body.certificatesReleased;
    for (const v of [true, false, original]) {
      const r = await post("/api/admin/stats", admin, { action: "toggle-certificates", released: v });
      expect(r.body.certificatesReleased).toBe(v);
      expect((await get("/api/admin/stats", admin)).body.certificatesReleased).toBe(v);
    }
  });
});

/** Read the files out of an .xlsx (a zip) without any extra library. */
function unzip(buf: Buffer): Record<string, string> {
  const out: Record<string, string> = {};
  let i = 0;
  while (buf.readUInt32LE(i) === 0x04034b50) {
    const method = buf.readUInt16LE(i + 8);
    const size = buf.readUInt32LE(i + 18);
    const nameLen = buf.readUInt16LE(i + 26);
    const extraLen = buf.readUInt16LE(i + 28);
    const name = buf.subarray(i + 30, i + 30 + nameLen).toString("utf8");
    const data = buf.subarray(i + 30 + nameLen + extraLen, i + 30 + nameLen + extraLen + size);
    out[name] = (method === 8 ? inflateRawSync(data) : data).toString("utf8");
    i += 30 + nameLen + extraLen + size;
  }
  return out;
}

async function downloadAllMeals(query = "") {
  const res = await fetch(`${BASE}/api/admin/export-claims${query}`, { headers: { cookie: admin, "x-forwarded-for": "e2e-client" } });
  return { res, files: unzip(Buffer.from(await res.arrayBuffer())) };
}

describe("export: one meal (CSV)", () => {
  const rowsFor = (csv: string, pid: string) => csv.split("\r\n").filter((l) => l.includes(pid));
  const one = async (q: string) =>
    (await call("GET", `/api/admin/export-claims?${q}`, { cookie: admin })).text;

  it("is a clean CSV: Excel marker, readable header, no internal IDs, plain file name", async () => {
    const r = await call("GET", "/api/admin/export-claims?slot=D1_LUNCH", { cookie: admin });
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type") ?? "").toMatch(/text\/csv/);
    expect(r.headers.get("content-disposition") ?? "").toMatch(/attachment; filename="icaa2027_day_1_lunch_\d{12}\.csv"/);
    // UTF-8 marker so Excel shows "·" etc. correctly (fetch().text() hides it, so read bytes)
    const raw = Buffer.from(await (await fetch(`${BASE}/api/admin/export-claims?slot=D1_LUNCH`, { headers: { cookie: admin, "x-forwarded-for": "e2e-client" } })).arrayBuffer());
    expect([...raw.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const [header] = r.text.split("\r\n");
    expect(header).toBe("Name,PID,Categories,Roles,Served,Served at (IST),Served by");
    expect(r.text).not.toMatch(/^#/m); // no comment line above the header
    expect(r.text).not.toMatch(/[a-f0-9]{32}/); // no user IDs
  });

  it("slot, category and status filters work together", async () => {
    await scan(vol, P.att._id, "D1_LUNCH");
    const served = await one("slot=D1_LUNCH&status=served");
    const row = rowsFor(served, "ICAA27_GPC_901")[0];
    expect(row).toMatch(/^E2E Asha Attendee,ICAA27_GPC_901,GPC,General Participant,Yes,\d{4}-\d{2}-\d{2} \d{2}:\d{2},e2e-dash$/);
    expect(rowsFor(served, "ICAA27_VLT_907")).toHaveLength(0);

    const remainingVlt = await one("slot=D1_LUNCH&status=remaining&category=VLT");
    expect(rowsFor(remainingVlt, "ICAA27_VLT_907")[0]).toMatch(/,No,,$/);
    expect(rowsFor(remainingVlt, "ICAA27_GPC_901")).toHaveLength(0);

    // A person with a second category is included when filtering by it
    expect(rowsFor(await one("slot=D1_LUNCH&category=kns"), "ICAA27_AUT_903")[0]).toContain("AUT, KNS");
  });

  it("names with symbols stay in one cell; multi-category cells are quoted", async () => {
    const csv = await one("slot=D1_LUNCH");
    expect(rowsFor(csv, "ICAA27_ORG_999")[0]).toMatch(/^E2E O'Neil \(Dr\.\) \[Test\]\+,ICAA27_ORG_999,ORG,/);
    expect(rowsFor(csv, "ICAA27_AUT_903")[0]).toContain(`,"AUT, KNS","Author, Keynote Speaker",`);
  });
});

describe("export: all meals (Excel, one sheet per meal)", () => {
  it("is a real .xlsx with a Summary sheet and one sheet per meal", async () => {
    const { res, files } = await downloadAllMeals();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    expect(res.headers.get("content-disposition") ?? "").toMatch(/filename="icaa2027_meal_roster_all_meals_\d{12}\.xlsx"/);
    const names = [...files["xl/workbook.xml"].matchAll(/<sheet name="([^"]+)"/g)].map((m) => m[1]);
    expect(names).toEqual(["Summary", "Day 1 · Lunch", "Day 2 · Lunch", "Day 2 · Dinner", "Day 3 · Lunch"]);
  });

  it("each meal sheet lists only that meal's people, with the readable header and no IDs", async () => {
    await scan(vol, P.att._id, "D2_LUNCH");
    const { files } = await downloadAllMeals();
    const d1 = files["xl/worksheets/sheet2.xml"];
    const d2 = files["xl/worksheets/sheet3.xml"];
    for (const h of ["Name", "PID", "Served at (IST)", "Served by"]) expect(d1).toContain(`>${h}</t>`);
    expect(d1).toContain("ICAA27_GPC_908"); // registered for every meal
    expect(d1).toContain("ICAA27_ORG_999"); // Day 1 only
    expect(d2).not.toContain("ICAA27_ORG_999");
    expect(d2).toMatch(/ICAA27_GPC_901<\/t>.*?>Yes<\/t>.*?>e2e-dash<\/t>/);
    for (const xml of Object.values(files)) expect(xml).not.toMatch(/[a-f0-9]{32}/);
    expect(d1).toContain('<pane ySplit="1"'); // header stays visible while scrolling
    expect(d1).toContain("<autoFilter");
  });

  it("the summary counts match the volunteer headcount", async () => {
    const { files } = await downloadAllMeals();
    const sum = files["xl/worksheets/sheet1.xml"];
    const row = /Day 1 · Lunch<\/t><\/is><\/c><c r="B2"><v>(\d+)<\/v><\/c><c r="C2"><v>(\d+)<\/v>/.exec(sum);
    expect(row).toBeTruthy();
    const d = await testDb();
    const registered = await d.collection("users").countDocuments({ foodSlots: "D1_LUNCH" });
    const served = await d.collection("meal_claims").countDocuments({ slot: "D1_LUNCH" });
    expect(Number(row![1])).toBe(registered);
    expect(Number(row![2])).toBe(served);
  });

  it("filters apply to every sheet and are noted on the summary", async () => {
    const { files } = await downloadAllMeals("?category=KNS&status=remaining");
    expect(files["xl/worksheets/sheet1.xml"]).toContain("Keynote Speaker, remaining only");
    expect(files["xl/worksheets/sheet2.xml"]).toContain("ICAA27_KNS_902");
    expect(files["xl/worksheets/sheet2.xml"]).not.toContain("ICAA27_GPC_901");
  });

  it("unknown filter values are ignored rather than failing; admins only", async () => {
    expect((await call("GET", "/api/admin/export-claims?slot=NOPE&category=ZZZ&status=maybe", { cookie: admin })).status).toBe(200);
    expect((await call("GET", "/api/admin/export-claims", { cookie: vol })).status).toBe(401);
  });
});

describe("audit log", () => {
  it("lists newest first with names, and filters by result, meal and name", async () => {
    await scan(vol, P.att._id, "D1_LUNCH");
    await scan(vol, P.att._id, "D1_LUNCH");
    await scan(vol, P.d1Only._id, "D2_LUNCH");

    const mine = (await get("/api/admin/logs?q=E2E%20Asha", admin)).body;
    expect(mine.items.slice(0, 2).map((i: { reason: string }) => i.reason)).toEqual(["ALREADY_CLAIMED", "OK"]);
    expect(mine.items[0]).toMatchObject({ name: P.att.name, volunteer: "e2e-dash", slot: "D1_LUNCH", kind: "meal" });

    const ok = (await get("/api/admin/logs?result=ok&q=E2E", admin)).body;
    expect(ok.items.every((i: { success: boolean }) => i.success)).toBe(true);
    const denied = (await get("/api/admin/logs?result=denied&q=E2E", admin)).body;
    expect(denied.items.every((i: { success: boolean }) => !i.success)).toBe(true);
    const d2 = (await get("/api/admin/logs?slot=D2_LUNCH&q=E2E", admin)).body;
    expect(d2.items.every((i: { slot: string }) => i.slot === "D2_LUNCH")).toBe(true);
  });

  it("counts add up: served + denied = meal scans", async () => {
    const c = (await get("/api/admin/logs", admin)).body.counts;
    const d = await testDb();
    const meal = await d.collection("scan_log").countDocuments({ kind: { $ne: "attendance" } });
    expect(c.ok + c.denied).toBe(meal);
    expect(c.total).toBe(await d.collection("scan_log").countDocuments());
  });

  it("cursor paging walks everything once, newest to oldest", async () => {
    const seen = new Set<string>();
    let last = Infinity;
    let cursor: string | null = null;
    let pages = 0;
    do {
      const url: string = `/api/admin/logs?limit=40${cursor ? `&before=${encodeURIComponent(cursor)}` : ""}`;
      const r: any = (await get(url, admin)).body;
      for (const i of r.items) {
        expect(seen.has(i._id)).toBe(false);
        seen.add(i._id);
        const t = new Date(i.ts).getTime();
        expect(t).toBeLessThanOrEqual(last);
        last = t;
      }
      cursor = r.nextCursor;
      pages++;
    } while (cursor && pages < 100);
    expect(seen.size).toBe((await get("/api/admin/logs", admin)).body.counts.total);
  });

  it("live polling returns only rows newer than the given time", async () => {
    const top = (await get("/api/admin/logs?limit=1", admin)).body.items[0];
    expect((await get(`/api/admin/logs?after=${encodeURIComponent(top.ts)}`, admin)).body.items).toHaveLength(0);
    await new Promise((r) => setTimeout(r, 20));
    await scan(vol, P.vlt._id, "D3_LUNCH");
    const fresh = (await get(`/api/admin/logs?after=${encodeURIComponent(top.ts)}`, admin)).body.items;
    expect(fresh.map((i: { name: string }) => i.name)).toEqual([P.vlt.name]);
  });

  it("attendance rows are kept apart from meal counts", async () => {
    await setGate(admin, "KNS");
    const before = (await get("/api/admin/logs", admin)).body.counts;
    await mark(vol, P.spk._id, "D2");
    const after = (await get("/api/admin/logs", admin)).body.counts;
    expect(after.present).toBe(before.present + 1);
    expect(after.attendance).toBe(before.attendance + 1);
    expect(after.ok).toBe(before.ok);
    expect(after.denied).toBe(before.denied);
    await setGate(admin, null);
  });

  it("bad paging values are tolerated", async () => {
    for (const q of ["limit=0", "limit=-5", "limit=abc", "limit=100000", "before=garbage", "after=garbage", "slot=%24where"]) {
      const r = await get(`/api/admin/logs?${q}`, admin);
      expect(r.status, q).toBe(200);
      expect(r.body.items.length, q).toBeLessThanOrEqual(100);
    }
  });
});

describe("public certificate download", () => {
  it("unknown or malformed ids reveal nothing", async () => {
    for (const url of [
      `/api/certificates/${"f".repeat(32)}/0/download`,
      "/api/certificates/nope/0/download",
      `/api/certificates/${P.att._id}/abc/download`,
      `/api/certificates/${P.att._id}/-1/download`,
    ]) {
      expect((await call("GET", url, { headers: { "x-forwarded-for": "e2e-cert" } })).status, url).toBe(404);
    }
  });
});

// The PDF comes straight from Drive, so what to expect depends on whether it is there
describe("proceedings", () => {
  const page = (id: string) => get(`/certificates/${id}`);
  // Only the answer's first part: the real file is large
  const status = async (path: string) => {
    const r = await fetch(`${BASE}${path}`, { headers: { "x-forwarded-for": "e2e-cert" } });
    const text = r.ok ? "" : await r.text();
    if (r.ok) await r.body?.cancel();
    return [r.status, text];
  };
  const download = (id: string) => status(`/api/certificates/${id}/proceedings/download`);
  const release = async (certificatesReleased: boolean) =>
    (await testDb())
      .collection<{ _id: string }>("settings")
      .updateOne({ _id: "flags" }, { $set: { certificatesReleased } }, { upsert: true });
  const offered = async (id: string) => /proceedings\/download/.test((await page(id)).text);

  let uploaded = false;
  beforeAll(async () => {
    uploaded = (await status("/api/proceedings/download"))[0] === 200;
  });

  it("the public page offers it to everyone, released or not", async () => {
    await release(false);
    const html = async () => (await get("/2027/proceedings")).text;
    expect(await html()).toContain("Volume 17427");
    // The page is kept for a minute, so it may take that long to follow Drive
    await expect
      .poll(async () => (await html()).includes('href="/api/proceedings/download"'), { timeout: 75_000, interval: 2_000 })
      .toBe(uploaded);
  }, 80_000);

  it("an author gets it on their certificate page after release, not before", async () => {
    await release(true);
    expect(await offered(P.autSpk._id)).toBe(uploaded);
    expect((await download(P.autSpk._id))[0]).toBe(uploaded ? 200 : 404);
    await release(false);
    expect(await offered(P.autSpk._id)).toBe(false);
    expect((await download(P.autSpk._id))[0]).toBe(404);
  });

  it("other certificate pages show no sign of it, and its link looks like any wrong link", async () => {
    await release(true);
    const madeUp = await download("f".repeat(32));
    expect(madeUp[0]).toBe(404);
    for (const p of [P.att, P.vlt, P.odd, P.spk]) {
      const r = await page(p._id);
      expect(r.status, p.name).toBe(200);
      expect(r.text, p.name).not.toMatch(/proceedings\/download|Download Proceedings/);
      expect(await download(p._id), p.name).toEqual(madeUp);
    }
  });

  afterAll(() => release(false));
});
