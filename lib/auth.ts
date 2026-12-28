import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { db } from "./db";
import type { VolunteerDoc } from "./types";

const COOKIE = "icaa_vol";
const ADMIN_COOKIE = "icaa_admin";
const key = () => new TextEncoder().encode(process.env.AUTH_SECRET);

/**
 * Two kinds of staff sign-in, nothing else:
 * - volunteer: name + password, `icaa_vol` cookie (scanner only)
 * - admin: the master key, `icaa_admin` cookie (dashboard)
 */
export interface Session {
  sub: string;
  name: string;
  role: "volunteer";
}

export async function createSession(
  v: Pick<VolunteerDoc, "_id" | "name" | "sessionVersion">,
) {
  const jwt = await new SignJWT({
    name: v.name,
    role: "volunteer",
    ver: v.sessionVersion ?? 0,
  })
    .setProtectedHeader({ alg: "HS256" })
    // String(): volunteers created before the id fix were stored with an ObjectId
    .setSubject(String(v._id))
    .setExpirationTime("12h")
    .sign(key());

  (await cookies()).set(COOKIE, jwt, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
}

export async function clearSession() {
  (await cookies()).set(COOKIE, "", { maxAge: 0, path: "/" });
}

/**
 * The signed-in volunteer. The account is checked on every request, so
 * disabling, resetting or signing someone out works at once.
 */
export async function getSession(): Promise<Session | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;

  let claims: Session & { ver?: number };
  try {
    const { payload } = await jwtVerify(token, key());
    if (payload.role !== "volunteer" || typeof payload.name !== "string")
      return null;
    claims = payload as unknown as Session & { ver?: number };
  } catch {
    return null;
  }

  const vol = await (await db())
    .collection<VolunteerDoc>("volunteers")
    .findOne(
      { name: claims.name },
      { projection: { active: 1, sessionVersion: 1 } },
    );
  if (
    !vol?.active ||
    String(vol._id) !== claims.sub ||
    (vol.sessionVersion ?? 0) !== (claims.ver ?? 0)
  )
    return null;

  return { sub: claims.sub, name: claims.name, role: "volunteer" };
}

export async function createAdminSession() {
  const jwt = await new SignJWT({ role: "admin", name: "Administrator" })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject("admin")
    .setExpirationTime("24h")
    .sign(key());

  (await cookies()).set(ADMIN_COOKIE, jwt, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 60 * 60 * 24,
  });
}

export async function clearAdminSession() {
  (await cookies()).set(ADMIN_COOKIE, "", { maxAge: 0, path: "/" });
}

export async function getAdminSession(): Promise<boolean> {
  const token = (await cookies()).get(ADMIN_COOKIE)?.value;
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, key());
    // Only a token minted by the master-key login (subject "admin") counts;
    // a volunteer token copied into this cookie never does.
    return payload.role === "admin" && payload.sub === "admin";
  } catch {
    return false;
  }
}
