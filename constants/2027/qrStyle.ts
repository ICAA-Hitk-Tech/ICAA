// Look of the printed meal / certificate QR codes (scripts/generate-qrs.ts).
// Change colours and the logo here; nothing else needs editing.
//
// Keep every colour dark enough to read against white: the generator refuses
// a colour whose contrast with the background is below MIN_CONTRAST.

export const QR_STYLE = {
  /** Behind the code and the label. Keep white. */
  background: "#FFFFFF",

  /**
   * One colour per category (from the ID card design): every dot and corner
   * square of a QR is drawn in its PID's category colour. Light card colours
   * use the darkest shade of the same hue that still scans on white.
   */
  categoryColors: {
    // PROVISIONAL: AUT and ORG match the ID card design; the rest are
    // placeholders until the card colours for these categories are decided.
    AUT: "#235A3A", // Author: brand green
    CMC: "#1C4E7A", // Committee Chair: deep blue
    CPC: "#8C1C13", // Cultural Participant: maroon
    GPC: "#278E74", // General Participant: sea green
    ORG: "#151510", // Organiser: ink
    REV: "#9A6500", // Reviewer: deep amber
    SSC: "#4B3B8F", // Session Chair: indigo
    SPC: "#1A6857", // Student Participant: deep teal-green
    VLT: "#9A4A00", // Volunteer: burnt orange
    KNS: "#0B4F6C", // Keynote Speaker: deep teal-blue
    MISC: "#6B2D5C", // Miscellaneous (buffer passes): plum
  },
  /** Used if a PID has no known category. */
  fallbackColor: "#151510",

  /** "square" matches a classic QR; "round" draws circles. */
  dotShape: "round" as "square" | "round",

  /** Logo in the centre (any shape; a wide wordmark is fine). */
  logoPath: "public/ICAA Logo.png",
  /** Logo width as a share of the code width. Keep at or below 0.45. */
  logoWidth: 0.34,

  /** White margin on all four sides, in dots. The image is a perfect square
   *  and the PID sits centred inside the bottom margin, so this also sets the
   *  PID's size. 3 is compact for framing; scanners need at least 2. */
  quietZone: 3,
  /** PID height as a share of the bottom margin (the rest is split evenly
   *  above and below it). */
  pidScale: 0.58,
  /** Colour of the PID under the code (site "ink"). */
  ink: "#151510",
  /** Font of the PID under the code: site fonts first, then Windows look-alikes. */
  monoFont: "Roboto Mono, Spline Sans Mono, Consolas, Courier New, monospace",
} as const;

/** Lowest allowed contrast (WCAG ratio) between a dot colour and the background. */
export const MIN_CONTRAST = 4;
