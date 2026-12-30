import { PDFDocument } from "pdf-lib";
import { parsePid } from "./ids";
import type { CategoryCode } from "../constants/2027/categories";

/** Everyone's PIDs in one category, in number order: page 1 is the first, page 2 the second... */
export function pidsInCategory(
  rows: { name: string; pids: string[] }[],
  cat: CategoryCode,
): { pid: string; name: string }[] {
  return rows
    .flatMap((r) => r.pids.map((pid) => ({ pid, name: r.name })))
    .filter((r) => parsePid(r.pid)?.cat === cat)
    .sort((a, b) => a.pid.localeCompare(b.pid));
}

/** Splits a PDF into one-page PDFs. Refuses if the page count is not exactly `expected`. */
export async function splitPdf(
  bytes: Uint8Array,
  expected: number,
): Promise<Uint8Array[]> {
  const source = await PDFDocument.load(bytes);
  const pages = source.getPageCount();
  if (pages !== expected) {
    throw new Error(
      `the PDF has ${pages} page(s) but the CSV has ${expected} PID(s) in this category`,
    );
  }
  const out: Uint8Array[] = [];
  for (let i = 0; i < pages; i++) {
    const single = await PDFDocument.create();
    const [page] = await single.copyPages(source, [i]);
    single.addPage(page);
    out.push(await single.save());
  }
  return out;
}
