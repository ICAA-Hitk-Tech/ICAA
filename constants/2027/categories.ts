// The prefix for participant IDs (e.g. ICAA27_AUT_001)
export const PID_PREFIX = "ICAA27";

// The 3-letter code inside a PID decides the role label on the card and the certificate title
export const CATEGORIES = {
  // proceedings: true = their certificate page also offers the proceedings PDF
  AUT: { role: "Author", certificate: "Certificate of Excellence", proceedings: true },
  CMC: { role: "Committee Chair", certificate: "Certificate of Distinction" },
  CPC: { role: "Cultural Participant", certificate: "Certificate of Acknowledgment" },
  GPC: { role: "General Participant", certificate: "Certificate of Appreciation" },
  ORG: { role: "Organizer", certificate: "Certificate of Appreciation" },
  REV: { role: "Reviewer", certificate: "Certificate of Distinction" },
  SSC: { role: "Session Chair", certificate: "Certificate of Distinction" },
  SPC: { role: "Student Participant", certificate: "Certificate of Appreciation" },
  VLT: { role: "Volunteer", certificate: "Certificate of Acknowledgment" },
  // Keynote speakers: no certificate; their QR opens a thank-you page (thanks: true) instead.
  KNS: { role: "Keynote Speaker", certificate: null, thanks: true },
  // Buffer passes: food only. certificate: null = no certificate, and their QR opens a 404 instead of a certificate page.
  MISC: { role: "Miscellaneous", certificate: null },
} as const;

export type CategoryCode = keyof typeof CATEGORIES;

/** Whether this category's QR opens the thank-you page (KNS). */
export const getsThankYou = (cat: CategoryCode): boolean =>
  "thanks" in CATEGORIES[cat] && CATEGORIES[cat].thanks === true;

/** Whether this category may download the proceedings (AUT). */
export const getsProceedings = (cat: CategoryCode): boolean =>
  "proceedings" in CATEGORIES[cat] && CATEGORIES[cat].proceedings === true;

/** Whether this category gets a certificate (MISC, KNS do not). */
export const hasCertificate = (cat: CategoryCode): boolean =>
  CATEGORIES[cat].certificate !== null;
