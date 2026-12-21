// Draws one printable QR as a square image: dots in the PID's category colour
// on white, logo in the centre, and the PID in mono type under the code.
import QRCode from "qrcode";
import sharp from "sharp";
import { QR_STYLE, MIN_CONTRAST } from "../constants/2027/qrStyle";
import { parsePid } from "./ids";
// No types ship for this internal module: [row, col] centres of the small
// alignment squares for a QR version
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { getPositions } = require("qrcode/lib/core/alignment-pattern") as {
  getPositions: (version: number) => [number, number][];
};

type Style = typeof QR_STYLE;

const MODULE = 24; // px per QR module in the final image

/* ── colour checks ───────────────────────────────────────────────── */

const HEX = /^#[0-9a-fA-F]{6}$/;

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Problems with the style that would make codes hard to scan; empty = fine. */
export function styleProblems(style: Style = QR_STYLE): string[] {
  const out: string[] = [];
  const qrColors = [...Object.values(style.categoryColors), style.fallbackColor];
  const all = [style.background, style.ink, ...qrColors];
  for (const c of all) if (!HEX.test(c)) out.push(`"${c}" is not a #RRGGBB colour`);
  if (out.length) return out;
  for (const c of qrColors) {
    const r = contrast(c, style.background);
    if (r < MIN_CONTRAST)
      out.push(`${c} is too light on ${style.background} (contrast ${r.toFixed(1)}, need ${MIN_CONTRAST})`);
  }
  if (style.quietZone < 2) out.push("quietZone below 2 makes codes hard to scan");
  if (style.logoWidth > 0.45) out.push("logoWidth above 0.45 risks unreadable codes");
  return out;
}

/* ── drawing ─────────────────────────────────────────────────────── */

const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export async function renderQr(
  url: string,
  pid: string,
  logo: Buffer,
  style: Style = QR_STYLE,
): Promise<Buffer> {
  // H = 30% of the code can be covered (by the logo) and it still reads
  const qr = QRCode.create(url, { errorCorrectionLevel: "H" });
  // Whole code in the PID's category colour
  const cat = parsePid(pid)?.cat;
  const color = cat ? style.categoryColors[cat] : style.fallbackColor;
  const n = qr.modules.size;
  const QUIET = style.quietZone; // white margin round the code, in modules

  // Logo: trim its empty edges, then clear a box of whole modules shaped
  // like it (wide for a wordmark), with a one-module white margin around it
  const trimmed = await sharp(logo).trim().png().toBuffer();
  const meta = await sharp(trimmed).metadata();
  const aspect = (meta.width ?? 1) / (meta.height ?? 1);
  const even = (k: number) => (((n - k) % 2 === 0) ? k : k + 1); // keeps the box centred
  const boxW = even(Math.round(n * style.logoWidth) + 2);
  const boxH = even(Math.max(3, Math.round((boxW - 2) / aspect) + 2));
  const bx = (n - boxW) / 2;
  const by = (n - boxH) / 2;
  const inBox = (x: number, y: number) => x >= bx && x < bx + boxW && y >= by && y < by + boxH;
  const inFinder = (x: number, y: number) =>
    (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7);
  // Alignment squares (5x5) help readers line up the grid: drawn solid, not as dots
  const aligns = getPositions(qr.version).filter(
    ([r, c]) => !inFinder(c, r) && !inFinder(c - 2, r - 2) && !inFinder(c + 2, r + 2),
  );
  const inAlign = (x: number, y: number) =>
    aligns.some(([r, c]) => Math.abs(x - c) <= 2 && Math.abs(y - r) <= 2);

  /* ── layout: a perfect square that fills a square frame ──
   * The same white margin on all four sides; the PID is centred inside the
   * bottom margin. The PID is rendered, its real ink measured, and scaled to
   * an exact height, so this holds whatever font is installed. */
  const D = n * MODULE; // the code's own size, without margins
  const m = QUIET * MODULE; // margin on every side
  const W = D + 2 * m;
  const H = W;
  const renderPid = async (size: number) =>
    sharp(
      Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size * 14}" height="${size * 2}">
<rect width="100%" height="100%" fill="${style.background}"/>
<text x="${size * 0.5}" y="${size * 1.3}" font-family="${esc(style.monoFont)}" font-weight="700"
 font-size="${size}" letter-spacing="${size * 0.04}" fill="${style.ink}">${esc(pid)}</text></svg>`),
    )
      .trim({ background: style.background })
      .png()
      .toBuffer({ resolveWithObject: true });
  const probe = await renderPid(100);
  const wantH = Math.round(m * style.pidScale);
  let pidImg = await renderPid(Math.max(8, Math.round((100 * wantH) / probe.info.height)));
  if (pidImg.info.width > D) {
    // very long PID: shrink to the code's width
    pidImg = await renderPid(Math.round((100 * wantH * D) / pidImg.info.width / probe.info.height));
  }
  const pidW = pidImg.info.width;
  const pidH = pidImg.info.height;
  const ox = 0; // origin of the code incl. its margin
  const oy = 0;
  const pidTop = m + D + Math.round((m - pidH) / 2);
  const pidLeft = Math.round((W - pidW) / 2);

  const shapes: string[] = [];
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      if (!qr.modules.get(x, y) || inBox(x, y) || inFinder(x, y) || inAlign(x, y)) continue;
      const px = ox + (x + QUIET) * MODULE;
      const py = oy + (y + QUIET) * MODULE;
      const fill = color;
      shapes.push(
        style.dotShape === "round"
          ? `<circle cx="${px + MODULE / 2}" cy="${py + MODULE / 2}" r="${MODULE * 0.5}" fill="${fill}"/>`
          : `<rect x="${px}" y="${py}" width="${MODULE}" height="${MODULE}" fill="${fill}"/>`,
      );
    }

  // Finder patterns: 7x7 ring, white ring, 3x3 centre, drawn solid
  for (const [fx, fy] of [[0, 0], [n - 7, 0], [0, n - 7]]) {
    const x0 = ox + (fx + QUIET) * MODULE;
    const y0 = oy + (fy + QUIET) * MODULE;
    const c = color;
    shapes.push(
      `<rect x="${x0}" y="${y0}" width="${7 * MODULE}" height="${7 * MODULE}" fill="${c}"/>`,
      `<rect x="${x0 + MODULE}" y="${y0 + MODULE}" width="${5 * MODULE}" height="${5 * MODULE}" fill="${style.background}"/>`,
      `<rect x="${x0 + 2 * MODULE}" y="${y0 + 2 * MODULE}" width="${3 * MODULE}" height="${3 * MODULE}" fill="${c}"/>`,
    );
  }

  for (const [r, c] of aligns) {
    if (inBox(c, r)) continue; // under the logo: leave it to error correction
    const x0 = ox + (c - 2 + QUIET) * MODULE;
    const y0 = oy + (r - 2 + QUIET) * MODULE;
    shapes.push(
      `<rect x="${x0}" y="${y0}" width="${5 * MODULE}" height="${5 * MODULE}" fill="${color}"/>`,
      `<rect x="${x0 + MODULE}" y="${y0 + MODULE}" width="${3 * MODULE}" height="${3 * MODULE}" fill="${style.background}"/>`,
      `<rect x="${x0 + 2 * MODULE}" y="${y0 + 2 * MODULE}" width="${MODULE}" height="${MODULE}" fill="${color}"/>`,
    );
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<rect width="100%" height="100%" fill="${style.background}"/>
${shapes.join("")}
</svg>`;

  // Logo fitted inside the cleared box, keeping its shape
  const fitW = (boxW - 2) * MODULE;
  const fitH = (boxH - 2) * MODULE;
  const logoPng = await sharp(trimmed)
    .resize(fitW, fitH, { fit: "contain", background: { r: 255, g: 255, b: 255, alpha: 0 } })
    .png()
    .toBuffer();

  return sharp(Buffer.from(svg))
    .composite([
      { input: logoPng, left: ox + (bx + QUIET + 1) * MODULE, top: oy + (by + QUIET + 1) * MODULE },
      { input: pidImg.data, left: pidLeft, top: pidTop },
    ])
    .png()
    .toBuffer();
}
