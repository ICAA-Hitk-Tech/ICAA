/** Volunteer accounts: one-time invites, and cutting off access. */
import { createHash, randomBytes } from "node:crypto";
import type { Collection, Db } from "mongodb";
import { newId } from "./ids";
import { hashPassword } from "./pin";
import type { VolunteerDoc, VolunteerStatus } from "./types";

export const INVITE_HOURS = 24;
export const MIN_PASSWORD = 8;
const MAX_PASSWORD_BYTES = 72; // bcrypt ignores anything after this

const col = (d: Db): Collection<VolunteerDoc> =>
  d.collection<VolunteerDoc>("volunteers");

export const cleanName = (name: string) => name.trim().toLowerCase();

// Only the hash is stored: reading the database does not reveal working links
const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");

const newInvite = () => {
  const token = randomBytes(32).toString("base64url");
  return {
    token,
    fields: {
      inviteHash: hashToken(token),
      inviteExpires: new Date(Date.now() + INVITE_HOURS * 3600_000),
    },
  };
};

export function volunteerStatus(
  v: Pick<VolunteerDoc, "active" | "passwordHash" | "inviteExpires">,
  now = new Date(),
): VolunteerStatus {
  if (!v.active) return "disabled";
  if (v.passwordHash) return "active";
  return v.inviteExpires && v.inviteExpires > now ? "invited" : "expired";
}

/** Adds a volunteer without a password. Returns the invite token, or null if the name is taken. */
export async function inviteVolunteer(d: Db, name: string): Promise<string | null> {
  const { token, fields } = newInvite();
  try {
    // upsert, so two admins adding one name cannot create it twice
    const res = await col(d).updateOne(
      { name },
      {
        $setOnInsert: {
          _id: newId(),
          role: "volunteer",
          active: true,
          sessionVersion: 0,
          createdAt: new Date(),
          ...fields,
        },
      },
      { upsert: true },
    );
    return res.upsertedCount ? token : null;
  } catch (e) {
    if ((e as { code?: number })?.code === 11000) return null;
    throw e;
  }
}

/** New invite link. The old password, link and sessions stop working at once. */
export async function resetVolunteer(d: Db, name: string): Promise<string | null> {
  const { token, fields } = newInvite();
  const res = await col(d).updateOne(
    { name },
    {
      $set: { ...fields, active: true },
      $unset: { passwordHash: "" },
      $inc: { sessionVersion: 1 },
    },
  );
  return res.matchedCount ? token : null;
}

/** Signs the volunteer out of every phone; their password keeps working. */
export async function signOutVolunteer(d: Db, name: string): Promise<boolean> {
  const res = await col(d).updateOne({ name }, { $inc: { sessionVersion: 1 } });
  return res.matchedCount > 0;
}

/** Off: signed out everywhere and cannot sign in. On: the same password works again. */
export async function setVolunteerActive(
  d: Db,
  name: string,
  active: boolean,
): Promise<boolean> {
  const res = await col(d).updateOne(
    { name },
    active
      ? { $set: { active } }
      : {
          $set: { active },
          $unset: { inviteHash: "", inviteExpires: "" },
          $inc: { sessionVersion: 1 },
        },
  );
  return res.matchedCount > 0;
}

const openInvite = (token: string) => ({
  inviteHash: hashToken(token),
  inviteExpires: { $gt: new Date() },
  active: true,
});

/** The volunteer an unused, unexpired link belongs to. */
export const findInvite = (d: Db, token: string) =>
  col(d).findOne(openInvite(token));

/** Why a password is not acceptable, or null if it is fine. */
export function passwordProblem(password: string, name: string): string | null {
  if (password.length < MIN_PASSWORD)
    return `Use at least ${MIN_PASSWORD} characters.`;
  if (Buffer.byteLength(password) > MAX_PASSWORD_BYTES)
    return "That password is too long.";
  if (password.toLowerCase().includes(name))
    return "Don't use your username in the password.";
  return null;
}

/** Sets the password and uses up the link. Null if it was used, replaced or expired. */
export function acceptInvite(d: Db, token: string, password: string) {
  return col(d).findOneAndUpdate(
    openInvite(token),
    {
      $set: { passwordHash: hashPassword(password) },
      $unset: { inviteHash: "", inviteExpires: "" },
      $inc: { sessionVersion: 1 },
    },
    { returnDocument: "after" },
  );
}
