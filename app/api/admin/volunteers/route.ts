import { z } from "zod";
import { getAdminSession } from "@/lib/auth";
import { logAdmin } from "@/lib/adminLog";
import { db } from "@/lib/db";
import { json, requireJson } from "@/lib/http";
import {
  cleanName,
  inviteVolunteer,
  resetVolunteer,
  setVolunteerActive,
  signOutVolunteer,
} from "@/lib/volunteers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  action: z.enum(["invite", "reset", "sign-out", "disable", "enable"]),
  name: z.string().transform(cleanName),
});

/**
 * POST { action, name }, admin only.
 *   invite    add a volunteer      -> { invite: token }
 *   reset     new link, old password and sessions stop -> { invite: token }
 *   sign-out  end their sessions on every phone
 *   disable / enable
 */
export async function POST(req: Request) {
  if (!(await getAdminSession())) return json({ error: "Unauthorized" }, 401);
  const ctErr = requireJson(req);
  if (ctErr) return ctErr;

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "Invalid request" }, 400);
  const { action, name } = parsed.data;
  const d = await db();

  if (action === "invite") {
    if (name.length < 2 || name.length > 40)
      return json({ error: "Name must be 2 to 40 characters" }, 400);
    const invite = await inviteVolunteer(d, name);
    if (!invite) return json({ error: `'${name}' already exists` }, 400);
    await logAdmin(d, req, "Invited volunteer", `@${name}`);
    return json({ ok: true, volunteer: name, invite });
  }

  const notFound = () => json({ error: "Volunteer not found" }, 404);

  if (action === "reset") {
    const invite = await resetVolunteer(d, name);
    if (!invite) return notFound();
    await logAdmin(d, req, "Reset volunteer password", `@${name}`);
    return json({ ok: true, volunteer: name, invite });
  }

  if (action === "sign-out") {
    if (!(await signOutVolunteer(d, name))) return notFound();
    await logAdmin(d, req, "Signed volunteer out", `@${name}`);
    return json({ ok: true, volunteer: name });
  }

  if (!(await setVolunteerActive(d, name, action === "enable"))) return notFound();
  await logAdmin(
    d,
    req,
    action === "enable" ? "Enabled volunteer" : "Disabled volunteer",
    `@${name}`,
  );
  return json({ ok: true, volunteer: name });
}
