import { type NextRequest } from "next/server";
import { ObjectId, type Filter } from "mongodb";
import { ADMIN_LOG } from "@/lib/adminLog";
import { getAdminSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { json } from "@/lib/http";
import type { AdminLogDoc, AdminLogPage } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const LIMIT = 50;

/** GET ?before=<last id> -> admin actions, newest first, 50 at a time. */
export async function GET(req: NextRequest) {
  if (!(await getAdminSession())) return json({ error: "Unauthorized" }, 401);

  const before = req.nextUrl.searchParams.get("before");
  const filter: Filter<AdminLogDoc & { _id: ObjectId }> =
    before && ObjectId.isValid(before) ? { _id: { $lt: new ObjectId(before) } } : {};

  const rows = await (await db())
    .collection<AdminLogDoc & { _id: ObjectId }>(ADMIN_LOG)
    .find(filter)
    .sort({ _id: -1 }) // ids are in time order
    .limit(LIMIT + 1)
    .toArray();

  const page = rows.slice(0, LIMIT);
  const body: AdminLogPage = {
    items: page.map((r) => ({
      _id: r._id.toString(),
      ts: r.at.toISOString(),
      action: r.action,
      detail: r.detail,
      ip: r.ip,
    })),
    nextCursor: rows.length > LIMIT ? page[page.length - 1]._id.toString() : null,
  };
  return json(body);
}
