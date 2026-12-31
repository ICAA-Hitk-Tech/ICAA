/* eslint-disable @typescript-eslint/no-explicit-any -- API responses are checked field by field */
/**
 * Shared helpers for the end-to-end suite.
 *
 * The suite talks to a RUNNING app (default http://localhost:3000, override
 * with E2E_BASE_URL) and to the database in .env. It only ever creates and
 * deletes its own records:
 *   participants  _id starting "0e2e"  (valid 32-hex ids, so the scanner accepts them)
 *   volunteers    name starting "e2e-"
 *   scan log rows volunteer starting "e2e-"
 * Settings it changes are restored at the end (see global-setup.ts).
 */
import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { SignJWT } from "jose";
import { MongoClient, type Db } from "mongodb";
import { SLOT_IDS } from "@/constants/2027/mealSlots";

/* ── Environment ───────────────────────────────────────────────── */

export function loadEnv(): Record<string, string> {
  const file = path.resolve(process.cwd(), ".env");
  const out: Record<string, string> = {};
  if (!fs.existsSync(file)) return out;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return out;
}

export const env = { ...loadEnv(), ...process.env } as Record<string, string>;
export const BASE = env.E2E_BASE_URL || "http://localhost:3000";

/* ── Test data ids ─────────────────────────────────────────────── */

export const ID_PREFIX = "0e2e";
/** Valid 32-char hex id for test participant n */
export const uid = (n: number) => ID_PREFIX + n.toString(16).padStart(28, "0");
export const ID_FILTER = { $regex: `^${ID_PREFIX}` };
export const VOL_PREFIX = "e2e-";

/** Test participants. PIDs use numbers 9xx so they never clash with real ones. */
export const P = {
  att: { _id: uid(1), name: "E2E Asha Attendee", PIDs: ["ICAA27_GPC_901"], foodSlots: ["D1_LUNCH", "D2_LUNCH", "D2_DINNER", "D3_LUNCH"] },
  spk: { _id: uid(2), name: "E2E Sunil Speaker", PIDs: ["ICAA27_KNS_902"], foodSlots: ["D1_LUNCH", "D2_LUNCH", "D2_DINNER", "D3_LUNCH"] },
  // Primary category AUT, but also a speaker: must be gated when the gate is KNS
  autSpk: { _id: uid(3), name: "E2E Mira Author-Speaker", PIDs: ["ICAA27_AUT_903", "ICAA27_KNS_904"], foodSlots: ["D1_LUNCH", "D2_LUNCH", "D2_DINNER", "D3_LUNCH"] },
  d1Only: { _id: uid(4), name: "E2E Dev Dayone", PIDs: ["ICAA27_GPC_905"], foodSlots: ["D1_LUNCH"] },
  spkD2: { _id: uid(5), name: "E2E Rina Speaker Daytwo", PIDs: ["ICAA27_KNS_906"], foodSlots: ["D2_LUNCH", "D2_DINNER"] },
  vlt: { _id: uid(6), name: "E2E Vik Volunteer", PIDs: ["ICAA27_VLT_907"], foodSlots: ["D1_LUNCH", "D2_LUNCH", "D2_DINNER", "D3_LUNCH"] },
  // Used only by the concurrency test
  race: { _id: uid(7), name: "E2E Raj Race", PIDs: ["ICAA27_GPC_908"], foodSlots: ["D1_LUNCH", "D2_LUNCH", "D2_DINNER", "D3_LUNCH"] },
  // Odd characters in the name, for search escaping
  odd: { _id: uid(8), name: "E2E O'Neil (Dr.) [Test]+", PIDs: ["ICAA27_ORG_999"], foodSlots: ["D1_LUNCH"] },
} as const;
export const ALL_TEST_USERS = Object.values(P);
export const NOT_A_USER = uid(0xdead);

/* ── Database ──────────────────────────────────────────────────── */

let client: MongoClient | null = null;
export async function testDb(): Promise<Db> {
  if (!env.MONGODB_URI) throw new Error("MONGODB_URI missing in .env");
  client ??= new MongoClient(env.MONGODB_URI);
  await client.connect();
  return client.db(env.MONGODB_DB);
}
export async function closeDb() {
  await client?.close();
  client = null;
}

/** Remove every record the suite may have created. */
export async function cleanTestData(d: Db) {
  const ids = ALL_TEST_USERS.map((u) => u._id) as string[];
  await Promise.all([
    d.collection<{ _id: string }>("users").deleteMany({ _id: ID_FILTER }),
    d.collection("meal_claims").deleteMany({ userId: { $in: ids } }),
    d.collection("meal_blocks").deleteMany({ userId: { $in: ids } }),
    d.collection("meal_allows").deleteMany({ userId: { $in: ids } }),
    d.collection("attendance").deleteMany({ userId: { $in: ids } }),
    d.collection("scan_log").deleteMany({
      $or: [{ volunteer: { $regex: `^${VOL_PREFIX}` } }, { userId: { $in: ids } }],
    }),
    d.collection("volunteers").deleteMany({ name: { $regex: `^${VOL_PREFIX}` } }),
    d.collection("login_attempts").deleteMany({ key: { $regex: "e2e" } }),
    d.collection("admin_log").deleteMany({ ip: { $regex: "^e2e-" } }),
  ]);
}

/** Reset per-test state for the test participants (claims, switches, attendance). */
export async function resetParticipants(d: Db) {
  const ids = ALL_TEST_USERS.map((u) => u._id) as string[];
  await Promise.all([
    d.collection("meal_claims").deleteMany({ userId: { $in: ids } }),
    d.collection("meal_blocks").deleteMany({ userId: { $in: ids } }),
    d.collection("meal_allows").deleteMany({ userId: { $in: ids } }),
    d.collection("attendance").deleteMany({ userId: { $in: ids } }),
  ]);
}

/* ── Sessions ──────────────────────────────────────────────────── */

const key = () => new TextEncoder().encode(env.AUTH_SECRET);

/** Admin session cookie, signed the same way the app signs it. */
export async function adminCookie(): Promise<string> {
  const jwt = await new SignJWT({ role: "admin", name: "Administrator" })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject("admin")
    .setExpirationTime("15m")
    .sign(key());
  return `icaa_admin=${jwt}`;
}

/** Volunteer session cookie, as the volunteer login issues it (the account must exist). */
export async function volunteerCookie(name = `${VOL_PREFIX}scanner`): Promise<string> {
  await (await testDb())
    .collection<{ _id: string }>("volunteers")
    .updateOne({ name }, { $setOnInsert: { _id: name, role: "volunteer", active: true } }, { upsert: true });
  return `icaa_vol=${await signedToken({ name, role: "volunteer" }, name)}`;
}

/** A correctly signed token with any claims, to try abusing the cookies. */
export async function signedToken(claims: Record<string, unknown>, sub: string): Promise<string> {
  return new SignJWT(claims)
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(sub)
    .setExpirationTime("15m")
    .sign(key());
}

export async function expiredAdminCookie(): Promise<string> {
  const jwt = await new SignJWT({ role: "admin" })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject("admin")
    .setExpirationTime(Math.floor(Date.now() / 1000) - 60)
    .sign(key());
  return `icaa_admin=${jwt}`;
}

export async function forgedAdminCookie(): Promise<string> {
  const jwt = await new SignJWT({ role: "admin" })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject("admin")
    .setExpirationTime("15m")
    .sign(new TextEncoder().encode("not-the-real-secret-" + randomBytes(8).toString("hex")));
  return `icaa_admin=${jwt}`;
}

export const randomPassword = () => `E2e-1${randomBytes(9).toString("base64url")}`;
/** A fake client address so rate-limit tests never lock out the real one. */
export const fakeIp = () => `e2e-${randomBytes(4).toString("hex")}`;

/* ── HTTP ──────────────────────────────────────────────────────── */

export interface Res<T = any> {
  status: number;
  body: T;
  text: string;
  headers: Headers;
}

export async function call<T = any>(
  method: string,
  url: string,
  opts: { cookie?: string; json?: unknown; raw?: string; contentType?: string; headers?: Record<string, string> } = {},
): Promise<Res<T>> {
  // Marks what the suite does in admin_log and login_attempts, for the clean-up
  const headers: Record<string, string> = { "x-forwarded-for": "e2e-client", ...(opts.headers ?? {}) };
  if (opts.cookie) headers.cookie = opts.cookie;
  let body: string | undefined;
  if (opts.json !== undefined) {
    body = JSON.stringify(opts.json);
    headers["content-type"] = opts.contentType ?? "application/json";
  } else if (opts.raw !== undefined) {
    body = opts.raw;
    headers["content-type"] = opts.contentType ?? "application/json";
  }
  const res = await fetch(BASE + url, { method, headers, body, redirect: "manual" });
  const text = await res.text();
  let parsed: unknown = text;
  try {
    parsed = JSON.parse(text);
  } catch {
    // not JSON
  }
  return { status: res.status, body: parsed as T, text, headers: res.headers };
}

export const get = <T = any>(url: string, cookie?: string) => call<T>("GET", url, { cookie });
export const post = <T = any>(url: string, cookie: string | undefined, json: unknown) =>
  call<T>("POST", url, { cookie, json });

/* ── App shortcuts ─────────────────────────────────────────────── */

export async function setActiveSlot(admin: string, slot: string | null) {
  const r = await post("/api/admin/stats", admin, { action: "set-active-slot", slot });
  if (r.status !== 200) throw new Error(`set-active-slot failed: ${r.status} ${r.text}`);
}

export async function setGate(admin: string, category: string | null) {
  const r = await post("/api/admin/stats", admin, { action: "set-attendance-category", category });
  if (r.status !== 200) throw new Error(`set gate failed: ${r.status} ${r.text}`);
}

/** The raw request a phone sends; the server checks `slot` against the live meal. */
export const rawScan = (vol: string, id: string, slot: string | null) =>
  post("/api/admin/scan", vol, { id, slot });

/** Scans for a meal, switching it on for the moment of the scan if it isn't. */
export async function scan(vol: string, id: string, slot: string) {
  const flags = (await testDb()).collection<{ _id: string; activeMealSlot?: string | null }>("settings");
  const before = (await flags.findOne({ _id: "flags" }))?.activeMealSlot ?? null;
  if (before === slot || !SLOT_IDS.includes(slot)) return rawScan(vol, id, slot);
  const set = (activeMealSlot: string | null) => flags.updateOne({ _id: "flags" }, { $set: { activeMealSlot } });
  await set(slot);
  const r = await rawScan(vol, id, slot);
  await set(before);
  return r;
}

export const mark = (vol: string, id: string, day?: string) =>
  post("/api/attendance", vol, day ? { id, day } : { id });

export const setAccess = (admin: string, slot: string, userId: string, enabled: boolean) =>
  post("/api/admin/meal-access", admin, { action: "set", slot, userId, enabled });

/** One participant's row on the Meal Access tab. */
export async function accessRow(admin: string, slot: string, userId: string) {
  const r = await get(`/api/admin/meal-access?slot=${slot}&q=${encodeURIComponent(
    ALL_TEST_USERS.find((u) => u._id === userId)!.PIDs[0],
  )}`, admin);
  return (r.body.items as any[]).find((i) => i.userId === userId);
}
