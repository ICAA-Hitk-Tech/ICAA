import { describe, expect, it } from "vitest";
import { processScan, type ScanDeps } from "@/lib/scan";

const ID = "a".repeat(32);
const user = { _id: ID, name: "Test Person", foodSlots: ["D1_LUNCH", "D2_LUNCH"], PIDs: ["ICAA27_GPC_001"] };
const INSIDE_D1 = new Date("2027-01-06T13:00:00+05:30");

function deps(over: Partial<ScanDeps> = {}) {
  const claims = new Map<string, { claimedAt: Date; claimedBy: string }>();
  const d: ScanDeps = {
    findUser: async (id) => (id === ID ? user : null),
    insertClaim: async (c) => {
      const k = `${c.userId}:${c.slot}`;
      if (claims.has(k)) throw Object.assign(new Error("dup"), { code: 11000 });
      claims.set(k, { claimedAt: c.claimedAt, claimedBy: c.claimedBy });
    },
    findClaim: async (u, s) => claims.get(`${u}:${s}`) ?? null,
    access: async () => "on",
    now: () => INSIDE_D1,
    ignoreWindow: false,
    ...over,
  };
  return d;
}
const run = (d: ScanDeps, id: unknown, slot: unknown = "D1_LUNCH") =>
  processScan(d, { id, slot, volunteer: "vol" });

describe("processScan", () => {
  it("serves an eligible participant inside the window", async () => {
    expect(await run(deps(), ID)).toEqual({ status: "OK", name: "Test Person" });
  });

  it("refuses a second scan with who/when of the first", async () => {
    const d = deps();
    await run(d, ID);
    const r = await run(d, ID);
    expect(r.status).toBe("ALREADY_CLAIMED");
    expect(r.by).toBe("vol");
    expect(r.at).toBe(INSIDE_D1.toISOString());
  });

  it("rejects unknown slots before anything else", async () => {
    expect((await run(deps(), ID, "D9_BRUNCH")).status).toBe("BAD_SLOT");
    expect((await run(deps(), ID, null)).status).toBe("BAD_SLOT");
  });

  it.each([["short"], ["A".repeat(32)], ["g".repeat(32)], [123], [null], ["a".repeat(33)]])(
    "rejects malformed id %j",
    async (bad) => {
      expect((await run(deps(), bad)).status).toBe("INVALID");
    },
  );

  it("rejects a well-formed id that is not a participant", async () => {
    expect((await run(deps(), "b".repeat(32))).status).toBe("INVALID");
  });

  it("refuses outside the serving window (before and after)", async () => {
    for (const t of ["2027-01-06T11:59:00+05:30", "2027-01-06T15:31:00+05:30", "2027-01-07T13:00:00+05:30"]) {
      const r = await run(deps({ now: () => new Date(t) }), ID);
      expect(r.status, t).toBe("WRONG_TIME");
    }
  });

  it("accepts exactly at the window edges", async () => {
    for (const t of ["2027-01-06T12:00:00+05:30", "2027-01-06T15:30:00+05:30"]) {
      expect((await run(deps({ now: () => new Date(t) }), ID)).status, t).toBe("OK");
    }
  });

  it("ignores the window when told to (testing switch)", async () => {
    const r = await run(deps({ ignoreWindow: true, now: () => new Date("2020-01-01") }), ID);
    expect(r.status).toBe("OK");
  });

  it("refuses a meal the participant did not register for", async () => {
    const r = await run(deps({ ignoreWindow: true }), ID, "D2_DINNER");
    expect(r.status).toBe("NOT_ELIGIBLE");
  });

  it("refuses when the admin switched the meal off", async () => {
    expect((await run(deps({ access: async () => "blocked" }), ID)).status).toBe("BLOCKED");
  });

  it("refuses when attendance is not marked", async () => {
    expect((await run(deps({ access: async () => "absent" }), ID)).status).toBe("NO_ATTENDANCE");
  });

  it("checks eligibility before the access gate (clear message)", async () => {
    const r = await run(deps({ ignoreWindow: true, access: async () => "absent" }), ID, "D2_DINNER");
    expect(r.status).toBe("NOT_ELIGIBLE");
  });

  it("does not write a claim when refused", async () => {
    let wrote = false;
    const d = deps({ access: async () => "blocked", insertClaim: async () => void (wrote = true) });
    await run(d, ID);
    expect(wrote).toBe(false);
  });

  it("re-throws unexpected database errors", async () => {
    const d = deps({ insertClaim: async () => { throw new Error("db down"); } });
    await expect(run(d, ID)).rejects.toThrow("db down");
  });
});
