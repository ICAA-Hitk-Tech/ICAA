import { CATEGORIES, PID_PREFIX } from "../constants/2027/categories";
import { parsePid } from "./ids";

/** Where a PID's QR lives inside out/qrs: grouped by category,
 * e.g. "AUT/ICAA27_AUT_001.png". Forward slash so it also reads well in CSVs. */
export function qrFile(pid: string): string {
  return `${parsePid(pid)?.cat ?? "OTHER"}/${pid}.png`;
}

const csvCell = (v: string) =>
  /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;

/** One row per person: secret id, primary PID, all PIDs, roles, and the QR url.
 * Every PID of a person gets its own printed QR, all encoding the same url,
 * so a second card cannot claim a second meal. */
export function tokenMapCsv(
  users: { _id: string; name: string; PIDs: string[] }[],
  siteUrl?: string,
  prefix: string = PID_PREFIX,
): string {
  const base = (
    siteUrl ||
    process.env.SITE_URL ||
    "https://icaa.co.in"
  ).replace(/\/$/, "");
  const sorted = [...users].sort((a, b) =>
    (a.PIDs[0] || "").localeCompare(b.PIDs[0] || ""),
  );
  const lines = ["id,primary_pid,pids,name,roles,url"];
  for (const u of sorted) {
    const roles = [
      ...new Set(
        u.PIDs.map((pid) => parsePid(pid, prefix))
          .filter(Boolean)
          .map((p) => CATEGORIES[p!.cat].role),
      ),
    ].join("; ");
    lines.push(
      [
        u._id,
        u.PIDs[0],
        u.PIDs.join(";"),
        csvCell(u.name),
        csvCell(roles),
        `${base}/certificates/${u._id}`,
      ].join(","),
    );
  }
  return lines.join("\n") + "\n";
}
