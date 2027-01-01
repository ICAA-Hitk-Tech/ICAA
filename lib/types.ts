// ─── Database / Domain Models ──────────────────────────────────────────────

export interface UserCertDoc {
  fileId: string;
  fileName?: string;
  syncedAt?: Date;
}

export interface UserDoc {
  _id: string; // random 32-hex string = secret token inside the QR
  name: string;
  PIDs: string[]; // array of PIDs; first is primary
  foodSlots: string[]; // meal slots eligible to claim
  certs: Record<string, UserCertDoc>; // PID -> Certificate entry
  createdAt?: Date;
  updatedAt?: Date;
}

export interface ClaimDoc {
  userId: string;
  slot: string;
  claimedAt: Date;
  claimedBy: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface VolunteerDoc {
  _id: string;
  name: string;
  /** Missing until the volunteer sets one through their invite link */
  passwordHash?: string;
  role: "volunteer";
  active: boolean;
  /** Raised to sign them out everywhere: older session cookies stop matching */
  sessionVersion?: number;
  /** SHA-256 of the unused invite token */
  inviteHash?: string;
  inviteExpires?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

export type VolunteerStatus = "active" | "invited" | "expired" | "disabled";

/** Something an admin did in the dashboard */
export interface AdminLogDoc {
  at: Date;
  action: string;
  detail: string;
  ip: string;
}

export interface AdminLogPage {
  items: Array<{ _id: string; ts: string; action: string; detail: string; ip: string }>;
  nextCursor: string | null;
}

export interface SettingsDoc {
  _id: string; // "flags"
  certificatesReleased?: boolean;
  activeMealSlot?: string | null;
  /** Category whose meals need attendance first (null/absent = gate off) */
  attendanceCategory?: string | null;
  /** The proceedings PDF in Drive, found by sync-certs (absent = not offered) */
  proceedings?: { fileId: string; syncedAt: Date };
  /** "Member Login" link in the public footer (absent = hidden) */
  adminLinkVisible?: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface ScanLogDoc {
  claimedAt: Date;
  volunteer: string;
  slot: string;
  status: string;
  userId: string;
  rawIdPrefix?: string;
  /** "attendance" rows record attendance marking; slot then holds the day */
  kind?: "meal" | "attendance";
  createdAt?: Date;
  updatedAt?: Date;
}

/** One record per participant whose meal is switched OFF for a slot.
 *  No record = allowed (default ON for everyone registered for the slot). */
export interface MealBlockDoc {
  _id: string; // `${slot}:${userId}`
  userId: string;
  slot: string;
  blockedAt: Date;
}

/** Admin switched a participant ON by hand although the attendance gate
 *  would keep them off (no attendance marked). */
export interface MealAllowDoc {
  _id: string; // `${slot}:${userId}`
  userId: string;
  slot: string;
  allowedAt: Date;
}

/** A participant of the gate category marked present for a conference day. */
export interface AttendanceDoc {
  _id: string; // `${day}:${userId}`
  userId: string;
  day: string; // "D1"
  markedAt: Date;
  markedBy: string;
}

export interface LoginAttemptDoc {
  key: string;
  windowStart: Date;
  count: number;
  createdAt?: Date;
  updatedAt?: Date;
}

export type ScanStatus =
  | "OK"
  | "ALREADY_CLAIMED"
  | "NOT_ELIGIBLE"
  | "MEAL_OFF" // every meal is switched off
  | "MEAL_CHANGED" // the phone still had the previous meal
  | "INVALID"
  | "BAD_SLOT"
  | "BLOCKED"
  | "NO_ATTENDANCE"
  | "NETWORK";

/** Results of marking attendance (POST /api/attendance). */
export type AttendanceStatus =
  | "PRESENT" // marked now
  | "ALREADY_PRESENT"
  | "NOT_GATED" // not in the attendance category: nothing to mark
  | "NO_MEAL_DAY" // in the category, but no meal registered on that day
  | "NO_GATE" // admin has not set an attendance category
  | "BAD_DAY"
  | "INVALID"
  | "NETWORK";

export interface AttendanceResult {
  status: AttendanceStatus;
  name?: string;
  day?: string;
  /** NO_MEAL_DAY: the days this person does have meals on, e.g. ["D2"] */
  mealDays?: string[];
  at?: string;
  by?: string;
}

/** GET /api/attendance — what the volunteer attendance screen shows. */
export interface AttendanceInfo {
  category: string | null;
  role: string | null;
  day: string;
  dayLabel: string;
  /** People in the category registered for any of the day's meals */
  expected: number;
  present: number;
}

export interface ScanResult {
  status: ScanStatus;
  name?: string;
  at?: string;
  by?: string;
  slot?: string;
}

export interface SlotStats {
  slot: string | null;
  activeSlot: string | null;
  eligible: number;
  claimed: number;
  remaining: number;
}

export interface SearchUserResult {
  id: string;
  name: string;
  primaryPid: string;
  roles: string;
  foodSlots: string[];
  claimedSlots: string[];
  /** Slots where admin switched this participant's meal off */
  blockedSlots?: string[];
  /** Slots still off because attendance is not marked for that day */
  absentSlots?: string[];
  /** Holds the attendance category */
  gated?: boolean;
  /** Days this participant was marked present */
  presentDays?: string[];
}

export interface RosterEntry {
  userId: string;
  name: string;
  primaryPid: string;
  /** Category codes from all of the user's PIDs (primary first), e.g. ["AUT","SPK"] */
  categories: string[];
  served: boolean;
  /** Meal switched off by admin for this slot */
  blocked?: boolean;
  /** Off because attendance is not marked for the slot's day */
  absent?: boolean;
  claimedAt?: string;
  claimedBy?: string;
}

/** One row of the admin audit trail (GET /api/admin/logs). */
export interface AuditLogEntry {
  _id: string;
  kind?: "meal" | "attendance";
  ts: string;
  slot: string;
  volunteer: string;
  success: boolean;
  reason?: string;
  pid?: string;
  name?: string;
}

export interface AuditLogPage {
  items: AuditLogEntry[];
  nextCursor: string | null;
  counts: {
    total: number;
    ok: number;
    denied: number;
    /** attendance rows marked present */
    present: number;
    /** all attendance rows */
    attendance: number;
  };
}

export interface AdminStatsData {
  /** Attendance gate (null when off) with per-day expected / present counts */
  attendance: {
    category: string;
    role: string;
    days: Record<string, { expected: number; present: number }>;
  } | null;
  totalUsers: number;
  categoryCounts: Record<string, number>;
  slotCounts: Record<string, number>;
  eligiblePerSlot: Record<string, number>;
  certificatesReleased: boolean;
  adminLinkVisible: boolean;
  activeMealSlot: string | null;
  volunteers: Array<{
    _id: string;
    name: string;
    status: VolunteerStatus;
  }>;
  /** Per-slot roster: who is eligible, served, and remaining */
  roster: Record<string, RosterEntry[]>;
}

// ─── UI / Component Types ───────────────────────────────────────────────────

import { CARD } from "@/constants/2027/attractions";
import { ReactNode } from "react";

export type NavChild = { label: string; href: string };

export type NavItem =
  | { label: string; href: string; children?: never }
  | { label: string; children: NavChild[]; href?: never };

export interface StubProps {
  page: string;
  heading: string;
  description: string;
}

export interface InfoCardProps {
  icon: ReactNode;
  headerLabel: string;
  accentClass: string;
  diamondClass: string;
  tags: readonly string[];
  bodyText: string;
  footer?: ReactNode;
}

export interface TagPillProps {
  label: string;
}

export interface Hotel {
  name: string;
  image: string;
  address: string;
  phone: string;
  website: string;
  mapEmbedUrl: string;
}

export interface HotelCardProps {
  index: number;
  hotel: Hotel;
  isActive: boolean;
  setActiveIndex: React.Dispatch<React.SetStateAction<number>>;
}

export interface MapLayout {
  name: string;
  mapEmbedUrl: string;
}

export interface Attraction {
  url: string;
  title: string;
  desc: string;
}

export interface ImportantDate {
  event: string;
  date: string;
  oldDate?: string;
  time?: string;
  note?: string;
  isPassed?: boolean;
}

export interface KeynoteSpeaker {
  name: string;
  university: string;
  image: string;
  profileUrl: string;
  bannerImage?: string;
  talkTitle?: string;
  isOnline?: boolean;
}

export interface ProgramCommitteeMember {
  name: string;
  institution: string;
  role?: string;
}

export interface GalleryImage {
  url: string;
  title: string;
  desc: string;
}

export type CoverflowCardDimensions = CoverflowCardSizes[keyof CoverflowCardSizes];

export type CoverflowCardSizes = typeof CARD;

export interface CoverflowImageProps {
  index: number;
  rotateY: number;
  xOffset: number;
  zOffset: number;
  scale: number;
  opacity: number;
  card: CoverflowCardDimensions;
  cardBlur: string;
  d: number;
  isCenter: boolean;
  setActiveIndex: React.Dispatch<React.SetStateAction<number>>;
  img: GalleryImage;
}

export type DeviceType = "mobile" | "tablet" | "desktop";

export interface CardTransform {
  xOffset: number;
  rotateY: number;
  zOffset: number;
  scale: number;
  opacity: number;
  cardBlur: string;
}

export interface ToastProps {
  toastMessage: string;
  setToastMessage: React.Dispatch<React.SetStateAction<string | null>>;
}

export interface Proceeding {
  year: number;
  title: string;
  volume: string;
  editors: string;
  image: string;
  link: string;
  description: string;
}