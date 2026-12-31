/** Volunteer password rules. Used by the server and by the invite page. */

export const MIN_PASSWORD = 8;
const MAX_PASSWORD_BYTES = 72; // bcrypt ignores anything after this

export const PASSWORD_HINT = `At least ${MIN_PASSWORD} characters, with an uppercase letter, a lowercase letter, a number and a special character.`;

const NEEDS: [RegExp, string][] = [
  [/[A-Z]/, "an uppercase letter"],
  [/[a-z]/, "a lowercase letter"],
  [/[0-9]/, "a number"],
  [/[^A-Za-z0-9\s]/, "a special character"],
];

/** Why a password is not acceptable, or null if it is fine. */
export function passwordProblem(password: string): string | null {
  if (password.length < MIN_PASSWORD)
    return `Use at least ${MIN_PASSWORD} characters.`;
  if (new TextEncoder().encode(password).length > MAX_PASSWORD_BYTES)
    return "That password is too long.";
  const missing = NEEDS.filter(([re]) => !re.test(password)).map(([, what]) => what);
  return missing.length ? `Your password still needs ${missing.join(", ")}.` : null;
}
