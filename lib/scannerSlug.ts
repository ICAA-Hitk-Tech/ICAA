/**
 * Is this URL segment the secret staff slug (SCANNER_SLUG)?
 *
 * Next.js hands page params over still URL-encoded (a slug like `ab==`
 * arrives as `ab%3D%3D`), while route handlers get it decoded. Decode before
 * comparing so any slug works, whatever characters it contains.
 */
export function isScannerSlug(segment: string): boolean {
  const expected = process.env.SCANNER_SLUG;
  if (!expected) return false;
  if (segment === expected) return true;
  try {
    return decodeURIComponent(segment) === expected;
  } catch {
    return false; // malformed %-escape: never a match
  }
}
