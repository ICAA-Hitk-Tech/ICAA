// Splits each category's merged certificate PDF into one file per PID.
// Page 1 goes to the lowest PID of that category in data/master.csv, page 2 to the next...
// Reads  data/certificates/<CAT>.pdf          (you put these here)
// Writes out/certificates/<CAT>/<PID>.pdf     (replaces that category's old files)
// Usage: npm run split-certs          every PDF in data/certificates
//        npm run split-certs ORG      only this category

import fs from "node:fs";
import path from "node:path";
import { validateMaster } from "../lib/master";
import { pidsInCategory, splitPdf } from "../lib/splitCertificates";
import {
  CATEGORIES,
  PID_PREFIX,
  hasCertificate,
  type CategoryCode,
} from "../constants/2027/categories";

const MASTER = "data/master.csv";
const INPUT = "data/certificates";
const OUTPUT = "out/certificates";

type Row = { name: string; pids: string[] };

async function splitCategory(cat: string, file: string, rows: Row[]) {
  if (!Object.hasOwn(CATEGORIES, cat))
    throw new Error(
      `unknown category. Use one of: ${Object.keys(CATEGORIES).join(", ")}`,
    );
  const code = cat as CategoryCode;
  if (!hasCertificate(code))
    throw new Error("this category has no certificates");

  const people = pidsInCategory(rows, code);
  const files = await splitPdf(
    fs.readFileSync(path.join(INPUT, file)),
    people.length,
  );

  const dir = path.join(OUTPUT, cat);
  fs.rmSync(dir, { recursive: true, force: true }); // no leftovers from an earlier run
  fs.mkdirSync(dir, { recursive: true });
  console.log(`\n${cat}`);
  people.forEach(({ pid, name }, i) => {
    fs.writeFileSync(path.join(dir, `${pid}.pdf`), files[i]);
    console.log(`  page ${String(i + 1).padStart(3)} -> ${pid}.pdf  ${name}`);
  });
  return files.length;
}

async function main() {
  const only = process.argv[2]?.toUpperCase();
  fs.mkdirSync(INPUT, { recursive: true });
  const pdfs = fs
    .readdirSync(INPUT)
    .filter((f) => f.toLowerCase().endsWith(".pdf"))
    .map((file) => ({ file, cat: path.parse(file).name.toUpperCase() }))
    .filter((p) => !only || p.cat === only);
  if (!pdfs.length)
    throw new Error(
      `put the merged PDF(s) in ${INPUT} first, e.g. ${INPUT}/${only ?? "ORG"}.pdf`,
    );

  const { rows, issues } = validateMaster(fs.readFileSync(MASTER, "utf8"), {
    prefix: PID_PREFIX,
  });
  if (issues.some((i) => i.level === "error"))
    throw new Error(`${MASTER} has errors. Run npm run validate-master first.`);

  const done: string[] = [];
  const failed: string[] = [];
  for (const { file, cat } of pdfs) {
    try {
      done.push(`${cat} ${await splitCategory(cat, file, rows)}`);
    } catch (e) {
      failed.push(`${file}: ${(e as Error).message}`);
    }
  }

  if (done.length) {
    console.log(`\nSplit into ${OUTPUT}: ${done.join(", ")}`);
    console.log("Check that the names above match the pages before uploading.");
  }
  for (const f of failed) console.error(`NOT SPLIT  ${f}`);
  if (failed.length) process.exit(1);
}

main().catch((e) => {
  console.error("Split error:", e.message);
  process.exit(1);
});
