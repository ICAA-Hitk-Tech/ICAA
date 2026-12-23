import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";

/**
 * The given public URL if its file is in public/, otherwise undefined. Lists the
 * folder so capital letters must match, as on the live server. Server only; a
 * static page checks once, when it is built.
 */
export const publicFile = (url: string): string | undefined => {
  try {
    const files = readdirSync(join(process.cwd(), "public", dirname(url)));
    return files.includes(url.slice(url.lastIndexOf("/") + 1)) ? url : undefined;
  } catch {
    return undefined;
  }
};
