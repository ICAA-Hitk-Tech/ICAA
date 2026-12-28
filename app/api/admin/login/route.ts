import { randomBytes } from "node:crypto";
import { z } from "zod";
import { db, type VolunteerDoc } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/pin";
import { createSession } from "@/lib/auth";
import { json, requireJson } from "@/lib/http";
import { clientIp, hit } from "@/lib/ratelimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  name: z.string().max(100),
  password: z.string().max(200).optional(),
});

// A real hash that matches no password: unknown names take as long as known ones
const DUMMY = hashPassword(randomBytes(32).toString("hex"));

const WINDOW_MS = 10 * 60 * 1000;
/** Tries per 10 minutes. Volunteers on the venue Wi-Fi share one address. */
const PER_NAME_AND_ADDRESS = 5;
const PER_NAME = 30;
const PER_ADDRESS = 100;

export async function POST(req: Request) {
  const ctErr = requireJson(req);
  if (ctErr) return ctErr;

  const raw = await req.json().catch(() => ({}));
  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success)
    return json({ ok: false, error: "Invalid request body" }, 400);

  const name = parsed.data.name.trim().toLowerCase();
  const password = parsed.data.password ?? "";

  if (!password) {
    return json({ ok: false, error: "Password is required" }, 400);
  }

  const d = await db();

  const ip = clientIp(req);
  const pairKey = `login:${ip}:${name}`;
  const nameKey = `login-name:${name}`;
  // In this order: tries already refused for one address don't use up the
  // name's allowance, so one address cannot lock a volunteer out everywhere
  for (const [key, max] of [
    [`login-ip:${ip}`, PER_ADDRESS],
    [pairKey, PER_NAME_AND_ADDRESS],
    [nameKey, PER_NAME],
  ] as const) {
    if (!(await hit(d, key, { max, windowMs: WINDOW_MS })).allowed)
      return json({ ok: false, error: "Too many attempts" }, 429);
  }

  const vol = name
    ? await d.collection<VolunteerDoc>("volunteers").findOne({ name })
    : null;
  const hash = vol?.passwordHash || DUMMY;
  const passwordOk = verifyPassword(password, hash);

  if (!vol || !vol.active || !passwordOk) {
    // (the attempt was already counted above)
    await new Promise((r) => setTimeout(r, 600));
    return json(
      { ok: false, error: "Invalid volunteer name or password" },
      401,
    );
  }

  await d
    .collection("login_attempts")
    .deleteMany({ key: { $in: [pairKey, nameKey] } });
  await createSession(vol);
  return json({ ok: true });
}
