import { z } from "zod";
import { createSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { json, requireJson } from "@/lib/http";
import { clientIp, hit } from "@/lib/ratelimit";
import { passwordProblem } from "@/lib/password";
import { acceptInvite, findInvite } from "@/lib/volunteers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  password: z.string().max(200).optional(),
});

const EXPIRED = "This link has expired or was already used. Ask the admin for a new one.";

/**
 * POST { token }            -> { name } while the link is still good
 * POST { token, password }  -> sets the password, uses up the link, signs in
 */
export async function POST(req: Request) {
  const ctErr = requireJson(req);
  if (ctErr) return ctErr;

  const d = await db();
  const rl = await hit(d, `invite:${clientIp(req)}`, {
    max: 60,
    windowMs: 10 * 60 * 1000,
  });
  if (!rl.allowed) return json({ error: "Too many attempts. Please wait 10 minutes." }, 429);

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: EXPIRED }, 404);
  const { token, password } = parsed.data;

  const vol = await findInvite(d, token);
  if (!vol) return json({ error: EXPIRED }, 404);
  if (password === undefined) return json({ name: vol.name });

  const problem = passwordProblem(password);
  if (problem) return json({ error: problem }, 400);

  const done = await acceptInvite(d, token, password);
  if (!done) return json({ error: EXPIRED }, 404);

  await createSession(done);
  return json({ ok: true, name: done.name });
}
