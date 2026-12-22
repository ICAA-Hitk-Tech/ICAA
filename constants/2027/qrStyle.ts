// Look of the printed meal / certificate QR codes (scripts/generate-qrs.ts).
// Change colours and the logo here; nothing else needs editing.
//
// Keep every colour dark enough to read against white: the generator refuses
// a colour whose contrast with the background is below MIN_CONTRAST.

export const QR_STYLE = {
  /** Behind the code and the label. Keep white. */
  background: "#FFFFFF",

  /**
   * One colour per category (the year's brand colours): every dot and corner
   * square of a QR is drawn in its PID's category colour.
   */
  categoryColors: {
    // ICAA 2027 brand colours. These change every year: replace them with
    // the new edition's palette (see QR_SYSTEM_GUIDE.md).
    AUT: "#3b7b36", // Author: green
    CMC: "#1572ec", // Committee Chair: blue
    CPC: "#810152", // Cultural Participant: magenta-maroon
    GPC: "#9e6d0d", // General Participant: dark gold
    ORG: "#0f188c", // Organiser: navy
    REV: "#a55a21", // Reviewer: brown
    SSC: "#681eb2", // Session Chair: purple
    SPC: "#e52e3a", // Student Participant: red
    VLT: "#178a82", // Volunteer: teal
    KNS: "#681eb2", // Keynote Speaker: purple (same as Session Chair, intended)
    MISC: "#810152", // Miscellaneous (buffer passes)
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
