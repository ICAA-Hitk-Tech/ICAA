// Generates one QR per PID from out/token_map.csv into
// out/qrs/<CATEGORY>/<PID>.png, one folder per category.
// A person with several PIDs (e.g. ORG_002 and VLT_002) gets one QR per PID,
// and every one of them encodes the same secret code, so meals are still
// claimed once per person whichever card is scanned.
// Look (colours, logo, label) comes from constants/2027/qrStyle.ts.
// Also writes out/cards_for_designer.csv for badge printing.
// Usage: npx tsx scripts/generate-qrs.ts [token_map.csv] [out_dir]

import fs from "node:fs";
import path from "node:path";
import { parseCsv } from "../lib/master";
import { qrFile } from "../lib/tokenmap";
import { renderQr, styleProblems } from "../lib/qrImage";
import { QR_STYLE } from "../constants/2027/qrStyle";

async function main() {
  const tokenMapPath = process.argv[2] || path.join("out", "token_map.csv");
  const outDir = process.argv[3] || "out";
  if (!fs.existsSync(tokenMapPath)) {
    console.error(`Token map not found: ${tokenMapPath}. Please run the seed script first.`);
    process.exit(1);
  }

  const problems = styleProblems();
  if (problems.length) {
    console.error("Fix constants/2027/qrStyle.ts first:\n  " + problems.join("\n  "));
    process.exit(1);
  }
  if (!fs.existsSync(QR_STYLE.logoPath)) {
    console.error(`Logo not found: ${QR_STYLE.logoPath} (set logoPath in constants/2027/qrStyle.ts)`);
    process.exit(1);
  }
  const logo = fs.readFileSync(QR_STYLE.logoPath);

  const qrOutDir = path.join(outDir, "qrs");
  fs.mkdirSync(qrOutDir, { recursive: true });

  const [header, ...rows] = parseCsv(fs.readFileSync(tokenMapPath, "utf8"));
  const col = (name: string) => header.indexOf(name);
  const urlIdx = col("url");
  const pidIdx = col("primary_pid");
  const pidsIdx = col("pids");
  const nameIdx = col("name");
  const rolesIdx = col("roles");
  if (pidsIdx < 0)
    console.warn("token_map.csv has no 'pids' column: only primary PIDs get a QR. Re-run the seed script to get all.");

  const cell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const cards = ["pid,name,roles,qr_file,same_person_as"];
  let count = 0;
  const perFolder: Record<string, number> = {};

  for (const r of rows) {
    const url = r[urlIdx];
    const pids = pidsIdx >= 0 ? r[pidsIdx].split(";").filter(Boolean) : [r[pidIdx]];
    for (const pid of pids) {
      const file = qrFile(pid);
      const folder = path.dirname(file);
      fs.mkdirSync(path.join(qrOutDir, folder), { recursive: true });
      fs.writeFileSync(path.join(qrOutDir, file), await renderQr(url, pid, logo));
      // Drop the copy from before QRs were grouped, so no old image is printed
      fs.rmSync(path.join(qrOutDir, `${pid}.png`), { force: true });
      perFolder[folder] = (perFolder[folder] ?? 0) + 1;
      count++;
      cards.push(
        [pid, r[nameIdx], r[rolesIdx]].map(cell).join(",") +
          `,${file},${cell(pids.filter((p) => p !== pid).join("; "))}`,
      );
    }
  }

  // Clean spreadsheet for the card/badge designer (no secret codes or URLs)
  const designerCsvPath = path.join(outDir, "cards_for_designer.csv");
  fs.writeFileSync(designerCsvPath, cards.join("\n") + "\n");

  console.log(`Generated ${count} QR codes for ${rows.length} people in ${qrOutDir}`);
  for (const [folder, n] of Object.entries(perFolder).sort()) console.log(`  ${folder}/  ${n}`);
  console.log(`Generated designer handoff sheet: ${designerCsvPath}`);
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
