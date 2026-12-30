import type { Db } from "mongodb";
import type { AdminLogDoc } from "./types";
import { clientIp } from "./ratelimit";

export const ADMIN_LOG = "admin_log";

/**
 * Records something an admin did. Everyone shares the master key, so the
 * address is the only hint of who it was. A failed write never blocks the action.
 */
export async function logAdmin(
  d: Db,
  req: Request,
  action: string,
  detail = "",
): Promise<void> {
  try {
    await d
      .collection<AdminLogDoc>(ADMIN_LOG)
      .insertOne({ at: new Date(), action, detail, ip: clientIp(req) });
  } catch (e) {
    console.error("admin log failed:", e);
  }
}
