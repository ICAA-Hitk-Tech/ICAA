/** Invite links, cutting off access, login limits and the admin log. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { VOL_PREFIX, adminCookie, call, closeDb, env, fakeIp, get, post, randomPassword, testDb } from "./helpers";

let admin: string;
const run = Date.now().toString(36);
const volName = (n: string) => `${VOL_PREFIX}${n}-${run}`;

const manage = (action: string, name: string) => post("/api/admin/volunteers", admin, { action, name });
const accept = (token: string, password?: string) => post("/api/invite", undefined, { token, password });
const login = (name: string, password: string, ip = fakeIp()) =>
  call("POST", "/api/admin/login", { json: { name, password }, headers: { "x-forwarded-for": ip } });
const cookieOf = (r: { headers: Headers }) => /icaa_vol=[^;]+/.exec(r.headers.get("set-cookie") ?? "")![0];
const signedIn = async (cookie: string) => (await get("/api/admin/me", cookie)).status === 200;
const statusOf = async (name: string) =>
  (await get("/api/admin/stats", admin)).body.volunteers.find((v: { name: string }) => v.name === name)?.status;

/** A volunteer with a password and one signed-in phone. */
async function newVolunteer(name: string) {
  const password = randomPassword();
  const { invite } = (await manage("invite", name)).body;
  const r = await accept(invite, password);
  expect(r.status).toBe(200);
  return { password, cookie: cookieOf(r), invite };
}

beforeAll(async () => {
  admin = await adminCookie();
});
afterAll(closeDb);

describe("invite links", () => {
  it("work once: check, set a password, signed in", async () => {
    const name = volName("invite");
    const { invite } = (await manage("invite", name)).body;
    expect(invite).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(await statusOf(name)).toBe("invited");
    expect((await login(name, "anything-at-all")).status).toBe(401); // no password yet

    expect((await accept(invite)).body).toEqual({ name });
    const password = randomPassword();
    const r = await accept(invite, password);
    expect(await signedIn(cookieOf(r))).toBe(true);
    expect(await statusOf(name)).toBe("active");

    expect((await accept(invite)).status).toBe(404);
    expect((await accept(invite, randomPassword())).status).toBe(404);
    expect((await login(name, password)).status).toBe(200);
  });

  it("two people opening one link at the same moment: only one gets in", async () => {
    const { invite } = (await manage("invite", volName("race"))).body;
    const rs = await Promise.all([1, 2, 3, 4].map(() => accept(invite, randomPassword())));
    expect(rs.map((r) => r.status).sort()).toEqual([200, 404, 404, 404]);
  });

  it("refuse weak passwords without using up the link", async () => {
    const name = volName("weak");
    const { invite } = (await manage("invite", name)).body;
    for (const bad of ["", "Ab1!", "abcdefg1!", "ABCDEFG1!", "Abcdefgh!", "Abcdefg12", "Aa1!".repeat(20)])
      expect((await accept(invite, bad)).status, bad).toBe(400);
    // Using the username is allowed
    expect((await accept(invite, `${name}A1!`)).status).toBe(200);
  });

  it("stop working after 24 hours, and only a hash is stored", async () => {
    const name = volName("late");
    const { invite } = (await manage("invite", name)).body;
    const vols = (await testDb()).collection("volunteers");
    const doc = await vols.findOne({ name });
    expect(JSON.stringify(doc)).not.toContain(invite);
    const hours = (doc!.inviteExpires.getTime() - Date.now()) / 3600_000;
    expect(hours).toBeGreaterThan(23.9);
    expect(hours).toBeLessThanOrEqual(24);

    await vols.updateOne({ name }, { $set: { inviteExpires: new Date(Date.now() - 1000) } });
    expect((await accept(invite, randomPassword())).status).toBe(404);
    expect(await statusOf(name)).toBe("expired");
  });

  it("made-up and malformed links are refused", async () => {
    for (const t of ["", "x", "A".repeat(43), { $ne: null }])
      expect((await post("/api/invite", undefined, { token: t })).status).toBe(404);
  });

  it("are the only way in: an admin cannot set a password", async () => {
    const name = volName("direct");
    const password = randomPassword();
    expect((await post("/api/admin/stats", admin, { action: "create-volunteer", name, password })).status).toBe(400);
    const { invite } = (await post("/api/admin/volunteers", admin, { action: "invite", name, password })).body;
    expect(invite).toBeTruthy();
    expect((await login(name, password)).status).toBe(401); // the password sent along was ignored
    expect(await statusOf(name)).toBe("invited");
  });

  it("the page opens under the staff address only", async () => {
    expect((await call("GET", `/${env.SCANNER_SLUG}/invite`)).status).toBe(200);
    expect((await call("GET", "/not-the-address/invite")).status).toBe(404);
  });
});

describe("cutting off access takes effect at once", () => {
  it("sign out: every phone is out, the password still works", async () => {
    const name = volName("signout");
    const { password, cookie } = await newVolunteer(name);
    const second = cookieOf(await login(name, password));
    expect(await signedIn(second)).toBe(true);
    expect((await manage("sign-out", name)).status).toBe(200);
    expect(await signedIn(cookie)).toBe(false);
    expect(await signedIn(second)).toBe(false);
    expect(await signedIn(cookieOf(await login(name, password)))).toBe(true);
  });

  it("disable: signed out and cannot sign in or scan; enable restores the password, not old sessions", async () => {
    const name = volName("disable");
    const { password, cookie } = await newVolunteer(name);
    expect((await manage("disable", name)).status).toBe(200);
    expect(await statusOf(name)).toBe("disabled");
    expect(await signedIn(cookie)).toBe(false);
    expect((await post("/api/admin/scan", cookie, { id: "x", slot: "D1_LUNCH" })).status).toBe(401);
    expect((await login(name, password)).status).toBe(401);

    expect((await manage("enable", name)).status).toBe(200);
    expect(await signedIn(cookie)).toBe(false);
    expect((await login(name, password)).status).toBe(200);
  });

  it("disable also kills an unused invite", async () => {
    const name = volName("disable-invite");
    const { invite } = (await manage("invite", name)).body;
    await manage("disable", name);
    expect((await accept(invite, randomPassword())).status).toBe(404);
  });

  it("reset: old password, session and link stop; the new link works", async () => {
    const name = volName("reset");
    const { password, cookie } = await newVolunteer(name);
    const first = (await manage("reset", name)).body.invite;
    expect(await signedIn(cookie)).toBe(false);
    expect((await login(name, password)).status).toBe(401);
    const second = (await manage("reset", name)).body.invite;
    expect((await accept(first, randomPassword())).status).toBe(404);
    expect((await accept(second, randomPassword())).status).toBe(200);
  });

  it("unknown volunteers and actions are refused", async () => {
    for (const a of ["reset", "sign-out", "disable", "enable"])
      expect((await manage(a, volName("nobody"))).status, a).toBe(404);
    expect((await manage("delete", volName("nobody"))).status).toBe(400);
  });
});

describe("login limits", () => {
  it("one address sending many tries at the same moment still gets only 5", async () => {
    const name = volName("burst");
    const ip = fakeIp();
    const rs = await Promise.all(Array.from({ length: 15 }, () => login(name, "wrong-password", ip)));
    expect(rs.filter((r) => r.status === 401)).toHaveLength(5);
    expect(rs.filter((r) => r.status === 429)).toHaveLength(10);
  });

  it("many addresses together get 30 tries at one volunteer", async () => {
    const name = volName("spread");
    const rs = await Promise.all(Array.from({ length: 36 }, () => login(name, "wrong-password")));
    expect(rs.filter((r) => r.status === 401)).toHaveLength(30);
    expect(rs.filter((r) => r.status === 429)).toHaveLength(6);
  });
});

describe("admin log", () => {
  it("records what admins do, newest first, without secrets", async () => {
    const name = volName("logged");
    const { invite } = (await manage("invite", name)).body;
    await manage("disable", name);
    await call("POST", "/api/admin/auth", { json: { key: "wrong-key-e2e" }, headers: { "x-forwarded-for": fakeIp() } });
    const { body, text } = await get("/api/admin/activity", admin);
    const mine = body.items.filter((i: { ip: string }) => i.ip.startsWith("e2e-"));
    expect(mine[0]).toMatchObject({ action: "Wrong master key" });
    expect(mine[1]).toMatchObject({ action: "Disabled volunteer", detail: `@${name}`, ip: "e2e-client" });
    expect(mine[2]).toMatchObject({ action: "Invited volunteer", detail: `@${name}` });
    expect(text).not.toContain(invite);
    expect(text).not.toContain("wrong-key-e2e");
  });

  it("pages through older entries without repeats", async () => {
    const d = await testDb();
    await d.collection("admin_log").insertMany(
      Array.from({ length: 60 }, (_, i) => ({ at: new Date(), action: "Test", detail: String(i), ip: "e2e-paging" })),
    );
    const one = (await get("/api/admin/activity", admin)).body;
    expect(one.items).toHaveLength(50);
    const two = (await get(`/api/admin/activity?before=${one.nextCursor}`, admin)).body;
    const ids = [...one.items, ...two.items].map((i: { _id: string }) => i._id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
