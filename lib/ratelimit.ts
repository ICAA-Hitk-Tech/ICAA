import { type Db } from "mongodb";
import type { LoginAttemptDoc } from "./db";

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSec: number;
}

/**
 * DB-backed fixed-window rate limiter. Counting is a single atomic update, so
 * many requests sent at the same moment are all counted.
 * @param db - MongoDB database instance
 * @param key - e.g. `${ip}:${name}`
 * @param opts.max - max attempts in the window
 * @param opts.windowMs - window duration in milliseconds
 * @param opts.now - injectable clock (for tests)
 */
export async function hit(
  db: Db,
  key: string,
  opts: { max: number; windowMs: number; now?: Date },
): Promise<RateLimitResult> {
  const now = opts.now ?? new Date();
  // _id = key, so there can only ever be one counter per key
  const col = db.collection<LoginAttemptDoc & { _id: string }>("login_attempts");

  const expired = {
    $lte: [
      { $ifNull: ["$windowStart", new Date(0)] },
      new Date(now.getTime() - opts.windowMs),
    ],
  };
  const count = () =>
    col.findOneAndUpdate(
      { _id: key },
      [
        {
          $set: {
            key: { $literal: key },
            count: { $cond: [expired, 1, { $add: ["$count", 1] }] },
            windowStart: { $cond: [expired, now, "$windowStart"] },
          },
        },
      ],
      { upsert: true, returnDocument: "after" },
    );

  // Two first attempts at the same moment: the loser simply counts again
  const doc = await count().catch((e) => {
    if ((e as { code?: number })?.code === 11000) return count();
    throw e;
  });

  if (!doc || doc.count <= opts.max) return { allowed: true, retryAfterSec: 0 };

  const elapsed = now.getTime() - doc.windowStart.getTime();
  return {
    allowed: false,
    retryAfterSec: Math.max(1, Math.ceil((opts.windowMs - elapsed) / 1000)),
  };
}

/** The caller's address. On Vercel this header is set by Vercel, not the caller. */
export const clientIp = (req: Request): string =>
  req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
  req.headers.get("x-real-ip") ||
  "unknown";
