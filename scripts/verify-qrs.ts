// Verifies every generated QR PNG (one per PID) against the token map:
// each must decode to its person's url, so all of a person's cards match.
// Usage: npx tsx scripts/verify-qrs.ts [token_map.csv] [out_dir]

import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import jsQR from "jsqr";
import { parseCsv } from "../lib/master";
import { qrFile } from "../lib/tokenmap";

async function decodeQr(filePath: string, width?: number): Promise<string | null> {
  let img = sharp(filePath);
  if (width) img = img.resize(width);
  const { data, info } = await img.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const code = jsQR(new Uint8ClampedArray(data), info.width, info.height);
  return code ? code.data : null;
}

// Read each code at three sizes, like a phone at different distances. jsQR
// now and then misses a round-dot code at one exact size, so a code passes
// when at least two reads are right, and fails at once if any read gives a
// different person's url.
const SIZES = [undefined, 1000, 600];

async function main() {
  const tokenMapPath = process.argv[2] || path.join("out", "token_map.csv");
  if (!fs.existsSync(tokenMapPath)) {
    console.error(`Token map not found: ${tokenMapPath}`);
    process.exit(1);
  }

  const [header, ...rows] = parseCsv(fs.readFileSync(tokenMapPath, "utf8"));
  const col = (name: string) => header.indexOf(name);
  const urlIdx = col("url");
  const pidIdx = col("primary_pid");
  const pidsIdx = col("pids");

  const qrOutDir = path.join(process.argv[3] || "out", "qrs");
  if (!fs.existsSync(qrOutDir)) {
    console.error(`QR directory not found: ${qrOutDir}`);
    process.exit(1);
  }

  let failed = 0;
  let passed = 0;

  for (const r of rows) {
   const pids = pidsIdx >= 0 ? r[pidsIdx].split(";").filter(Boolean) : [r[pidIdx]];
   for (const pid of pids) {
    const expectedUrl = r[urlIdx];
    const file = path.join(qrOutDir, qrFile(pid));

    if (!fs.existsSync(file)) {
      console.error(`FAIL: Missing QR file for ${pid} at ${file}`);
      failed++;
      continue;
    }

    try {
      const reads = await Promise.all(SIZES.map((w) => decodeQr(file, w)));
      const right = reads.filter((d) => d === expectedUrl).length;
      const wrong = reads.find((d) => d !== null && d !== expectedUrl);
      if (!wrong && right >= 2) {
        console.log(`PASS: ${pid} -> ${expectedUrl} (${right}/${SIZES.length} reads)`);
        passed++;
      } else {
        console.error(
          `FAIL: ${pid} ${wrong ? `decoded "${wrong}"` : `read ${right}/${SIZES.length}`}, expected "${expectedUrl}"`,
        );
        failed++;
      }
    } catch (e) {
      console.error(`FAIL: ${pid} decode error: ${(e as Error).message}`);
      failed++;
    }
   }
  }

  console.log(`\nVerification Summary: ${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
