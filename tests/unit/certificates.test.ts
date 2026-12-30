import { beforeEach, describe, expect, it, vi } from "vitest";
import { PDFDocument } from "pdf-lib";
import { pidsInCategory, splitPdf } from "@/lib/splitCertificates";

const list = vi.hoisted(() => vi.fn());
vi.mock("googleapis", () => ({
  google: { drive: () => ({ files: { list } }) },
}));
vi.mock("google-auth-library", () => ({ GoogleAuth: class {} }));

async function samplePdf(pages: number) {
  const doc = await PDFDocument.create();
  for (let i = 1; i <= pages; i++) doc.addPage([100 + i, 200]); // width tells pages apart
  return doc.save();
}

describe("splitting certificates", () => {
  it("orders PIDs by number, whatever the CSV order", () => {
    const rows = [
      { name: "B", pids: ["ICAA27_ORG_002", "ICAA27_REV_001"] },
      { name: "A", pids: ["ICAA27_ORG_001"] },
    ];
    expect(pidsInCategory(rows, "ORG").map((p) => [p.pid, p.name])).toEqual([
      ["ICAA27_ORG_001", "A"],
      ["ICAA27_ORG_002", "B"],
    ]);
  });

  it("gives one page per file, in page order", async () => {
    const files = await splitPdf(await samplePdf(29), 29);
    expect(files).toHaveLength(29);
    for (const [i, bytes] of files.entries()) {
      const doc = await PDFDocument.load(bytes);
      expect(doc.getPageCount()).toBe(1);
      expect(doc.getPage(0).getWidth()).toBe(101 + i);
    }
  });

  it("refuses a PDF with the wrong number of pages", async () => {
    await expect(splitPdf(await samplePdf(28), 29)).rejects.toThrow(
      "28 page(s)",
    );
  });
});

describe("listing certificates in Drive", () => {
  const FOLDER = "application/vnd.google-apps.folder";
  const tree: Record<string, { id: string; name: string; mimeType: string }[]> =
    {
      root: [
        { id: "org", name: "ORG", mimeType: FOLDER },
        { id: "aut", name: "AUT", mimeType: FOLDER },
        { id: "f0", name: "ICAA27_GPC_001.pdf", mimeType: "application/pdf" },
      ],
      org: [
        { id: "f1", name: "ICAA27_ORG_001.pdf", mimeType: "application/pdf" },
      ],
      aut: [
        { id: "f2", name: "ICAA27_AUT_001.pdf", mimeType: "application/pdf" },
      ],
    };

  beforeEach(() => {
    vi.stubEnv("GOOGLE_SA_KEY", "{}");
    vi.stubEnv("DRIVE_FOLDER_ID", "root");
    list.mockImplementation(async ({ q }: { q: string }) => ({
      data: { files: tree[/^'(\w+)'/.exec(q)![1]] },
    }));
  });

  it("finds files at the top level and inside category folders", async () => {
    const { listDriveCertificates } = await import("@/lib/drive");
    const names = (await listDriveCertificates()).map((f) => f.name).sort();
    expect(names).toEqual([
      "ICAA27_AUT_001.pdf",
      "ICAA27_GPC_001.pdf",
      "ICAA27_ORG_001.pdf",
    ]);
  });
});
