/** Sign-in, sessions and who may call what. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  VOL_PREFIX,
  adminCookie,
  call,
  closeDb,
  expiredAdminCookie,
  fakeIp,
  forgedAdminCookie,
  signedToken,
  get,
  post,
  randomPassword,
  testDb,
  volunteerCookie,
} from "./helpers";

let admin: string;
let vol: string;

beforeAll(async () => {
  admin = await adminCookie();
  vol = await volunteerCookie();
});
afterAll(closeDb);

describe("admin pages and APIs refuse anyone who is not admin", () => {
  const adminGets = [
    "/api/admin/stats",
    "/api/admin/logs",
    "/api/admin/meal-access?slot=D1_LUNCH",
    "/api/admin/export-claims",
  ];

  it.each(adminGets)("GET %s → 401 without a session", async (url) => {
    expect((await get(url)).status).toBe(401);
  });

  it.each(adminGets)("GET %s → 401 with a volunteer session", async (url) => {
    expect((await get(url, vol)).status).toBe(401);
  });

  it.each(adminGets)("GET %s → 401 with an expired admin session", async (url) => {
    expect((await get(url, await expiredAdminCookie())).status).toBe(401);
  });

  it.each(adminGets)("GET %s → 401 with a forged admin session", async (url) => {
    expect((await get(url, await forgedAdminCookie())).status).toBe(401);
  });

  it("a volunteer token copied into the admin cookie is refused, even if it claims role admin", async () => {
    const volJwt = vol.split("=")[1];
    const fakeAdmin = await signedToken({ role: "admin", name: "e2e-sneaky" }, "e2e-sneaky");
    for (const cookie of [`icaa_admin=${volJwt}`, `icaa_admin=${fakeAdmin}`]) {
      expect((await get("/api/admin/stats", cookie)).status).toBe(401);
      expect((await post("/api/admin/undo", cookie, { key: "x", slot: "D1_LUNCH" })).status).toBe(401);
    }
  });

  it("there is no 'admin volunteer': a volunteer cookie claiming role admin is not a session", async () => {
    const t = await signedToken({ role: "admin", name: "e2e-lead" }, "e2e-lead");
    expect((await get("/api/admin/me", `icaa_vol=${t}`)).status).toBe(401);
    expect((await get("/api/scan/stats", `icaa_vol=${t}`)).status).toBe(401);
  });

  it("POST admin actions refuse volunteers", async () => {
    for (const [url, body] of [
      ["/api/admin/stats", { action: "toggle-certificates", released: true }],
      ["/api/admin/stats", { action: "set-admin-link", visible: true }],
      ["/api/admin/stats", { action: "set-attendance-category", category: "KNS" }],
      ["/api/admin/meal-access", { action: "enable-all", slot: "D1_LUNCH" }],
    ] as const) {
      expect((await post(url, vol, body)).status, url).toBe(401);
    }
  });

  it("the admin dashboard page redirects to login without a session", async () => {
    const slug = (await import("./helpers")).env.SCANNER_SLUG;
    const r = await call("GET", `/${slug}/admin`);
    expect([302, 303, 307, 308]).toContain(r.status);
    expect(r.headers.get("location") ?? "").toContain("/login");
  });

  it("an unknown scanner slug is a 404 (the staff URL stays secret)", async () => {
    expect((await call("GET", "/definitely-not-the-slug/admin")).status).toBe(404);
  });
});

describe("volunteer APIs refuse anyone without a volunteer session", () => {
  it.each([
    ["GET", "/api/scan/stats"],
    ["GET", "/api/admin/search?q=ab"],
    ["GET", "/api/attendance"],
    ["GET", "/api/admin/me"],
  ])("%s %s → 401", async (m, url) => {
    expect((await call(m, url)).status).toBe(401);
  });

  it("scan and attendance POSTs need a volunteer session (admin cookie is not enough)", async () => {
    for (const url of ["/api/admin/scan", "/api/attendance"]) {
      expect((await post(url, undefined, { id: "x", slot: "D1_LUNCH" })).status).toBe(401);
      expect((await post(url, admin, { id: "x", slot: "D1_LUNCH" })).status).toBe(401);
    }
  });
});

describe("admin master key login", () => {
  it("rejects a wrong key", async () => {
    const r = await call("POST", "/api/admin/auth", {
      json: { key: "wrong-key-e2e" },
      headers: { "x-forwarded-for": fakeIp() },
    });
    expect(r.status).toBe(401);
    expect(r.headers.get("set-cookie") ?? "").not.toContain("icaa_admin=ey");
  });

  it("rejects a missing key", async () => {
    const r = await call("POST", "/api/admin/auth", { json: {}, headers: { "x-forwarded-for": fakeIp() } });
    expect(r.status).toBe(400);
  });

  it("locks out after 5 wrong keys from one address", async () => {
    const ip = fakeIp();
    const codes: number[] = [];
    for (let i = 0; i < 6; i++) {
      const r = await call("POST", "/api/admin/auth", { json: { key: `wrong-${i}` }, headers: { "x-forwarded-for": ip } });
      codes.push(r.status);
    }
    expect(codes).toEqual([401, 401, 401, 401, 401, 429]);
  });

  it("reports whether the admin session is valid", async () => {
    expect((await get("/api/admin/auth", admin)).body).toEqual({ authenticated: true });
    expect((await get("/api/admin/auth")).body).toEqual({ authenticated: false });
  });

  it("logout clears the admin cookie", async () => {
    const r = await call("DELETE", "/api/admin/auth", { cookie: admin });
    expect(r.status).toBe(200);
    expect(r.headers.get("set-cookie") ?? "").toMatch(/icaa_admin=;/);
  });
});

describe("volunteer accounts", () => {
  const name = `${VOL_PREFIX}login-${Date.now().toString(36)}`;
  const password = randomPassword();

  it("admin creates a volunteer", async () => {
    const r = await post("/api/admin/stats", admin, { action: "create-volunteer", name: `  ${name.toUpperCase()} `, password });
    expect(r.status).toBe(200);
    expect(r.body.volunteer).toBe(name); // trimmed + lower-cased
    const list = (await get("/api/admin/stats", admin)).body.volunteers as { name: string; passwordHash?: string }[];
    const v = list.find((x) => x.name === name);
    expect(v).toBeTruthy();
    expect(v).not.toHaveProperty("passwordHash"); // hash never leaves the server
  });

  it("refuses duplicates, short names and short passwords", async () => {
    expect((await post("/api/admin/stats", admin, { action: "create-volunteer", name, password })).status).toBe(400);
    expect((await post("/api/admin/stats", admin, { action: "create-volunteer", name: "x", password })).status).toBe(400);
    expect((await post("/api/admin/stats", admin, { action: "create-volunteer", name: `${name}-2`, password: "short" })).status).toBe(400);
  });

  it("the volunteer signs in and gets a working session", async () => {
    const r = await call("POST", "/api/admin/login", {
      json: { name, password },
      headers: { "x-forwarded-for": fakeIp() },
    });
    expect(r.status).toBe(200);
    const cookie = /icaa_vol=[^;]+/.exec(r.headers.get("set-cookie") ?? "")?.[0];
    expect(cookie).toBeTruthy();
    const me = await get("/api/admin/me", cookie);
    expect(me.body).toEqual({ name, role: "volunteer" });
    // ...and that session is NOT an admin session
    expect((await get("/api/admin/stats", cookie)).status).toBe(401);
  });

  it("name is case-insensitive at sign-in", async () => {
    const r = await call("POST", "/api/admin/login", { json: { name: name.toUpperCase(), password }, headers: { "x-forwarded-for": fakeIp() } });
    expect(r.status).toBe(200);
  });

  it("wrong password, unknown name and empty password are refused", async () => {
    const h = { "x-forwarded-for": fakeIp() };
    expect((await call("POST", "/api/admin/login", { json: { name, password: "nope-nope" }, headers: h })).status).toBe(401);
    expect((await call("POST", "/api/admin/login", { json: { name: `${VOL_PREFIX}ghost`, password }, headers: { "x-forwarded-for": fakeIp() } })).status).toBe(401);
    expect((await call("POST", "/api/admin/login", { json: { name, password: "" }, headers: { "x-forwarded-for": fakeIp() } })).status).toBe(400);
  });

  it("requires a JSON body", async () => {
    const r = await call("POST", "/api/admin/login", { raw: `name=${name}`, contentType: "application/x-www-form-urlencoded" });
    expect(r.status).toBe(415);
  });

  it("allows 5 wrong passwords, then locks the name for that address", async () => {
    const ip = fakeIp();
    const codes: number[] = [];
    for (let i = 0; i < 6; i++) {
      codes.push((await call("POST", "/api/admin/login", { json: { name, password: `wrong-${i}` }, headers: { "x-forwarded-for": ip } })).status);
    }
    expect(codes).toEqual([401, 401, 401, 401, 401, 429]);
    // Even the right password is refused while locked
    expect((await call("POST", "/api/admin/login", { json: { name, password }, headers: { "x-forwarded-for": ip } })).status).toBe(429);
  });

  it("a disabled volunteer cannot sign in", async () => {
    const d = await testDb();
    await d.collection("volunteers").updateOne({ name }, { $set: { active: false } });
    const r = await call("POST", "/api/admin/login", { json: { name, password }, headers: { "x-forwarded-for": fakeIp() } });
    expect(r.status).toBe(401);
  });

  it("volunteer logout clears the cookie", async () => {
    const r = await call("POST", "/api/admin/logout", { cookie: vol });
    expect(r.headers.get("set-cookie") ?? "").toMatch(/icaa_vol=;/);
  });
});
