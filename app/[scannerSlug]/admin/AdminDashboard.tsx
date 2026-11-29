"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import {
  FaChartPie,
  FaListCheck,
  FaClockRotateLeft,
  FaUsers,
  FaSliders,
  FaXmark,
  FaLock,
  FaLockOpen,
  FaArrowRight,
  FaDownload,
  FaRotateRight,
  FaRightFromBracket,
  FaMagnifyingGlass,
} from "react-icons/fa6";
import type { AdminStatsData as StatsData } from "@/lib/types";
import { MEAL_SLOTS, SLOT_IDS } from "@/constants/2027/mealSlots";
import { CATEGORIES } from "@/constants/2027/categories";
import { BottomTabBar, type TabDef } from "../_components/StaffUI";

/* Mobile: one section per bottom tab (Overview / Roster / Activity / Team).
 * Desktop (lg+): KPIs + slot progress always visible, and the tabbed card
 * below switches between Audit Trail / Meal Roster / Volunteers. */
type AdminTab = "overview" | "roster" | "activity" | "volunteers";
type StatusFilter = "all" | "served" | "remaining";

const CATEGORY_CODES = Object.keys(CATEGORIES) as (keyof typeof CATEGORIES)[];

const SLOT_LABELS: Record<string, string> = {
  D1_LUNCH: "Day 1 · Lunch",
  D2_LUNCH: "Day 2 · Lunch",
  D2_DINNER: "Day 2 · Banquet Dinner",
  D3_LUNCH: "Day 3 · Lunch",
};
const slotLabel = (id: string) =>
  SLOT_LABELS[id] ?? MEAL_SLOTS.find((s) => s.id === id)?.label ?? id;
/** "D2_DINNER" -> "D2 Dinner" (fits in one line on phones) */
const slotShort = (id: string) =>
  id.replace(/_(\w)(\w*)/, (_m, a: string, b: string) => ` ${a}${b.toLowerCase()}`);

// Progress bar colour per slot (design system colours)
const SLOT_COLORS: Record<string, string> = {
  D1_LUNCH: "bg-sea-500",
  D2_LUNCH: "bg-grove-600",
  D2_DINNER: "bg-abyss-500",
  D3_LUNCH: "bg-gamboge",
};

const REASON_LABELS: Record<string, string> = {
  ALREADY_CLAIMED: "DUPLICATE",
  NOT_ELIGIBLE: "NOT ELIGIBLE",
  WRONG_TIME: "WRONG TIME",
  BAD_SLOT: "BAD SLOT",
};

const time = (iso?: string) =>
  iso
    ? new Date(iso).toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
        timeZone: "Asia/Kolkata",
      })
    : "—";

export default function AdminDashboard({ slug }: { slug: string }) {
  const [stats, setStats] = useState<StatsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState<AdminTab>("overview");

  // Roster filters
  const [rosterSlot, setRosterSlot] = useState<string | null>(null);
  const [rosterCat, setRosterCat] = useState<string>("ALL");
  const [rosterStatus, setRosterStatus] = useState<StatusFilter>("all");
  const [rosterSearch, setRosterSearch] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);

  // Lock page scroll while the phone filter sheet is open
  useEffect(() => {
    if (!filtersOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [filtersOpen]);

  // Volunteer form
  const [newVolName, setNewVolName] = useState("");
  const [newVolPass, setNewVolPass] = useState("");
  const [volStatus, setVolStatus] = useState<string | null>(null);
  const [creatingVol, setCreatingVol] = useState(false);

  const [togglingCerts, setTogglingCerts] = useState(false);
  const [settingSlot, setSettingSlot] = useState<string | null>(null);

  const loginUrl = `/${slug}/login?as=admin`;

  const fetchStats = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/admin/stats", { cache: "no-store" });
      if (res.status === 401) {
        window.location.assign(loginUrl);
        return;
      }
      if (!res.ok) throw new Error("Failed to load statistics");
      const data: StatsData = await res.json();
      setStats(data);
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load data");
    } finally {
      setRefreshing(false);
    }
  }, [loginUrl]);

  useEffect(() => {
    const first = setTimeout(fetchStats, 0);
    const interval = setInterval(fetchStats, 10000);
    return () => {
      clearTimeout(first);
      clearInterval(interval);
    };
  }, [fetchStats]);

  async function postAction(body: Record<string, unknown>) {
    const res = await fetch("/api/admin/stats", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.status === 401) {
      window.location.assign(loginUrl);
      throw new Error("Session expired");
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Request failed");
    return data;
  }

  async function handleSetActiveSlot(slot: string) {
    if (!stats || stats.activeMealSlot === slot || settingSlot) return;
    setSettingSlot(slot);
    try {
      await postAction({ action: "set-active-slot", slot });
      await fetchStats();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to set slot");
    } finally {
      setSettingSlot(null);
    }
  }

  async function handleToggleCertificates() {
    if (!stats) return;
    const target = !stats.certificatesReleased;
    const msg = target
      ? "Are you sure you want to RELEASE all certificates? Participants will immediately be able to view and download their certificates."
      : "Are you sure you want to LOCK certificates? Participants will see 'Not yet available'.";
    if (!confirm(msg)) return;
    setTogglingCerts(true);
    try {
      await postAction({ action: "toggle-certificates", released: target });
      await fetchStats();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Toggle failed");
    } finally {
      setTogglingCerts(false);
    }
  }

  async function handleCreateVolunteer(e: React.FormEvent) {
    e.preventDefault();
    setVolStatus(null);
    setCreatingVol(true);
    try {
      const data = await postAction({
        action: "create-volunteer",
        name: newVolName,
        password: newVolPass,
      });
      setVolStatus(`Volunteer '${data.volunteer}' created successfully!`);
      setNewVolName("");
      setNewVolPass("");
      await fetchStats();
    } catch (err: unknown) {
      setVolStatus(
        `Error: ${err instanceof Error ? err.message : "Error creating volunteer"}`,
      );
    } finally {
      setCreatingVol(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/admin/auth", { method: "DELETE" });
    window.location.assign(loginUrl);
  }

  /* ── Roster derivations ─────────────────────────────── */
  const activeRosterSlot = rosterSlot ?? stats?.activeMealSlot ?? SLOT_IDS[0];
  const slotRoster = useMemo(
    () => stats?.roster?.[activeRosterSlot] ?? [],
    [stats, activeRosterSlot],
  );
  const catCounts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const p of slotRoster)
      for (const cat of p.categories ?? []) c[cat] = (c[cat] || 0) + 1;
    return c;
  }, [slotRoster]);
  const catFiltered = useMemo(
    () =>
      rosterCat === "ALL"
        ? slotRoster
        : slotRoster.filter((p) => p.categories?.includes(rosterCat)),
    [slotRoster, rosterCat],
  );
  const servedCount = catFiltered.filter((p) => p.served).length;
  const remainingCount = catFiltered.length - servedCount;
  const rosterList = useMemo(() => {
    const q = rosterSearch.trim().toLowerCase();
    return catFiltered.filter(
      (p) =>
        (rosterStatus === "all" ||
          (rosterStatus === "served" ? p.served : !p.served)) &&
        (!q ||
          p.name.toLowerCase().includes(q) ||
          p.primaryPid?.toLowerCase().includes(q)),
    );
  }, [catFiltered, rosterStatus, rosterSearch]);

  const exportUrl = (() => {
    const qs = new URLSearchParams({ slot: activeRosterSlot });
    if (rosterCat !== "ALL") qs.set("category", rosterCat);
    if (rosterStatus !== "all") qs.set("status", rosterStatus);
    return `/api/admin/export-claims?${qs}`;
  })();

  const CAT_OPTIONS = ["ALL", ...CATEGORY_CODES] as const;
  const catName = (c: string) =>
    c === "ALL" ? "All" : CATEGORIES[c as keyof typeof CATEGORIES].role;
  const catCount = (c: string) =>
    c === "ALL" ? slotRoster.length : catCounts[c] || 0;
  const statusOptions = [
    ["all", "All", catFiltered.length, ""],
    ["served", "✓ Served", servedCount, ""],
    ["remaining", "○ Remaining", remainingCount, ""],
  ] as const;
  const activeFilterCount =
    (rosterCat !== "ALL" ? 1 : 0) + (rosterStatus !== "all" ? 1 : 0);

  /* ── Loading / error ────────────────────────────────── */
  if (!stats) {
    return (
      <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {error ? (
          <div className="p-6 bg-red-100 border-2 border-red-800 text-red-950 font-mono text-sm shadow-[4px_4px_0px_0px_var(--color-destructive)]">
            <strong>Error:</strong> {error}
          </div>
        ) : (
          <div className="py-20 text-center font-mono text-sm text-ink/70">
            <span className="inline-block animate-pulse">
              Loading real-time conference stats...
            </span>
          </div>
        )}
      </div>
    );
  }

  const totalServed = Object.values(stats.slotCounts).reduce(
    (a, b) => a + b,
    0,
  );

  const mobileTabs: TabDef<AdminTab>[] = [
    { id: "overview", label: "Overview", icon: FaChartPie },
    { id: "roster", label: "Roster", icon: FaListCheck },
    { id: "activity", label: "Activity", icon: FaClockRotateLeft },
    { id: "volunteers", label: "Team", icon: FaUsers },
  ];
  const desktopTabs: TabDef<AdminTab>[] = [
    { id: "activity", label: "Audit Trail", icon: FaClockRotateLeft },
    { id: "roster", label: "Meal Roster", icon: FaListCheck },
    { id: "volunteers", label: "Volunteers", icon: FaUsers },
  ];
  // On desktop "overview" is always on screen, so the card shows the audit trail
  const cardTab: AdminTab = tab === "overview" ? "activity" : tab;

  const tableWrap = "overflow-x-auto border-2 border-ink bg-paper";
  const thead = "bg-surface border-b-2 border-ink text-ink font-bold";

  return (
    <>
      <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Top Action Bar */}
        <div className="flex items-center justify-between gap-4 pb-3 border-b-2 border-ink">
          <div className="flex items-center gap-2 min-w-0">
            <span className="relative flex h-2 w-2 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-sea-500 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-sea-500"></span>
            </span>
            <span className="font-mono text-xs whitespace-nowrap truncate">
              <b className="uppercase tracking-wider text-sea-700">Live</b>
              <span className="text-ink/60"> · <span className="hidden sm:inline">auto-refreshes </span>every 10s</span>
            </span>
          </div>

          <div className="flex items-center gap-4 sm:gap-6 shrink-0">
            <a
              href="/api/admin/export-claims"
              className="inline-flex items-center gap-1.5 font-mono font-bold text-xs uppercase tracking-wider whitespace-nowrap underline underline-offset-4 decoration-2 cursor-pointer text-ink hover:text-sea-700"
              download
            >
              <FaDownload className="w-3 h-3" /> Export
              <span className="hidden sm:inline"> all slots CSV</span>
            </a>
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 font-mono font-bold text-xs uppercase tracking-wider whitespace-nowrap underline underline-offset-4 decoration-2 cursor-pointer text-red-700 hover:text-red-900"
            >
              <FaRightFromBracket className="w-3 h-3" /> Log out
            </button>
          </div>
        </div>

        {error && (
          <div className="p-3 bg-red-100 border-2 border-red-800 text-red-950 font-mono text-xs truncate">
            <strong>Error:</strong> {error}
          </div>
        )}

        {/* ── Overview: KPIs + slots (phones: Overview tab; desktop: always) ── */}
        <div
          className={`space-y-6 ${tab === "overview" ? "block" : "hidden"} lg:block`}
        >
          {/* KPIs: phone layout */}
          <div className="sm:hidden bg-surface border-2 border-ink shadow-[4px_4px_0px_0px_var(--color-ink)]">
            <div className="grid grid-cols-3 divide-x divide-ink/20">
              {[
                ["Registered", stats.totalUsers, "text-ink"],
                ["Volunteers", stats.volunteers.length, "text-ink"],
                ["Meals served", totalServed, "text-sea-700"],
              ].map(([label, value, tone]) => (
                <div key={label as string} className="px-3 py-3.5 min-w-0">
                  <div className="font-mono text-[10px] uppercase font-bold tracking-wider text-ink/60 truncate">
                    {label}
                  </div>
                  <div className={`mt-1 font-serif text-2xl font-black leading-none ${tone}`}>
                    {value}
                  </div>
                </div>
              ))}
            </div>
            <div className="px-3 py-2.5 border-t border-ink/20 flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-[11px] text-ink/60">
              {Object.entries(stats.categoryCounts).map(([cat, count]) => (
                <span key={cat} className="whitespace-nowrap">
                  <b className="text-ink">{cat}</b> {count}
                </span>
              ))}
            </div>
            <div className="px-3 py-3 border-t border-ink/20 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="font-mono text-[10px] uppercase font-bold tracking-wider text-ink/60">
                  Certificates
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 font-mono text-xs font-bold whitespace-nowrap">
                  {stats.certificatesReleased ? (
                    <>
                      <FaLockOpen className="w-3 h-3 text-sea-500" />
                      <span className="text-sea-700">Released</span>
                    </>
                  ) : (
                    <>
                      <FaLock className="w-3 h-3 text-ink/40" />
                      <span>Locked</span>
                    </>
                  )}
                  <span className="font-normal text-ink/50 truncate">
                    ·{" "}
                    {stats.certificatesReleased
                      ? "public"
                      : "hidden"}
                  </span>
                </div>
              </div>
              <button
                onClick={handleToggleCertificates}
                disabled={togglingCerts}
                className={`shrink-0 h-9 px-3 border-2 border-ink font-mono font-bold text-[11px] uppercase tracking-wider whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                  stats.certificatesReleased
                    ? "bg-paper text-red-700"
                    : "bg-ink text-paper"
                }`}
              >
                {togglingCerts
                  ? "Updating..."
                  : stats.certificatesReleased
                    ? "Lock"
                    : "Release"}
              </button>
            </div>
          </div>

          {/* KPI Cards (tablet / desktop) */}
          <div className="hidden sm:grid sm:grid-cols-2 lg:grid-cols-4 bg-surface border-2 border-ink shadow-[4px_4px_0px_0px_var(--color-ink)]">
            <div className="grid grid-cols-[1fr_auto] sm:grid-cols-1 gap-x-4 content-start p-4 sm:p-5 min-w-0 border-ink/20 border-b sm:border-r lg:border-b-0">
              <p className="col-start-1 font-mono text-[11px] sm:text-xs uppercase font-bold text-ink/70 truncate">
                Total Registered
              </p>
              <p className="col-start-2 row-start-1 row-span-3 self-center sm:col-start-1 sm:row-start-auto sm:row-span-1 sm:self-auto sm:mt-2 font-serif text-3xl sm:text-4xl font-black text-ink">
                {stats.totalUsers}
              </p>
              <div className="col-start-1 mt-1.5 sm:mt-3 flex flex-wrap gap-x-2.5 gap-y-0.5 font-mono text-[10px] sm:text-[11px] text-ink/70">
                {Object.entries(stats.categoryCounts).map(([cat, count]) => (
                  <span
                    key={cat}
                    className="whitespace-nowrap"
                  >
                    <b className="text-ink">{cat}</b> {count}
                  </span>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-[1fr_auto] sm:grid-cols-1 gap-x-4 content-start p-4 sm:p-5 min-w-0 border-ink/20 border-b lg:border-b-0 lg:border-r">
              <p className="col-start-1 font-mono text-[11px] sm:text-xs uppercase font-bold text-ink/70 truncate">
                Certificates
              </p>
              <p className="col-start-2 row-start-1 row-span-3 self-center sm:col-start-1 sm:row-start-auto sm:row-span-1 sm:self-auto sm:mt-2 font-serif text-3xl sm:text-4xl font-black text-ink flex items-center gap-2">
                {stats.certificatesReleased ? "Released" : "Locked"}
                {stats.certificatesReleased ? (
                  <FaLockOpen className="w-4 h-4 sm:w-5 sm:h-5 text-sea-500" />
                ) : (
                  <FaLock className="w-4 h-4 sm:w-5 sm:h-5 text-ink/40" />
                )}
              </p>
              <p className="col-start-1 font-mono text-[11px] text-ink/60 mt-1 sm:mt-3">
                {stats.certificatesReleased
                  ? "Participants can download them"
                  : "Hidden from participants"}
              </p>
              <button
                onClick={handleToggleCertificates}
                disabled={togglingCerts}
                className={`col-start-1 justify-self-start mt-2 sm:mt-3 inline-flex items-center gap-1.5 font-mono font-bold text-[11px] sm:text-xs uppercase tracking-wider whitespace-nowrap underline underline-offset-4 decoration-2 cursor-pointer disabled:opacity-50 ${
                  stats.certificatesReleased
                    ? "text-red-700 hover:text-red-900"
                    : "text-sea-700 hover:text-ink"
                }`}
              >
                {togglingCerts
                  ? "Updating..."
                  : stats.certificatesReleased
                    ? "Lock again"
                    : "Release now"}
                {!togglingCerts && <FaArrowRight className="w-3 h-3" />}
              </button>
            </div>

            <div className="grid grid-cols-[1fr_auto] sm:grid-cols-1 gap-x-4 content-start p-4 sm:p-5 min-w-0 border-ink/20 border-b sm:border-b-0 sm:border-r">
              <p className="col-start-1 font-mono text-[11px] sm:text-xs uppercase font-bold text-ink/70 truncate">
                Active Volunteers
              </p>
              <p className="col-start-2 row-start-1 row-span-3 self-center sm:col-start-1 sm:row-start-auto sm:row-span-1 sm:self-auto sm:mt-2 font-serif text-3xl sm:text-4xl font-black text-ink">
                {stats.volunteers.length}
              </p>
              <p className="col-start-1 font-mono text-[11px] text-ink/60 mt-1 sm:mt-3">
                Authorized scanner accounts
              </p>
            </div>

            <div className="grid grid-cols-[1fr_auto] sm:grid-cols-1 gap-x-4 content-start p-4 sm:p-5 min-w-0 border-ink/20">
              <p className="col-start-1 font-mono text-[11px] sm:text-xs uppercase font-bold text-ink/70 truncate">
                Total Meals Served
              </p>
              <p className="col-start-2 row-start-1 row-span-3 self-center sm:col-start-1 sm:row-start-auto sm:row-span-1 sm:self-auto sm:mt-2 font-serif text-3xl sm:text-4xl font-black text-sea-500">
                {totalServed}
              </p>
              <p className="col-start-1 font-mono text-[11px] text-ink/60 mt-1 sm:mt-3">
                Across all 4 meal slots
              </p>
            </div>
          </div>

          {/* Meal slots: flat section, no boxes */}
          <section>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-1 mb-3">
              <h3 className="font-serif text-xl font-bold text-ink">
                Meal Slot Headcount &amp; Progress
              </h3>
              <span className="font-mono text-xs text-ink/60">
                Choose which slot the volunteers scan with &quot;Set
                active&quot;.
              </span>
            </div>
            <div className="bg-surface border-2 border-ink shadow-[4px_4px_0px_0px_var(--color-ink)] divide-y divide-ink/15">
              {SLOT_IDS.map((slot) => {
                const served = stats.slotCounts[slot] || 0;
                const eligible = stats.eligiblePerSlot[slot] || 0;
                const pct =
                  eligible > 0 ? Math.round((served / eligible) * 100) : 0;
                const barColor = SLOT_COLORS[slot] ?? "bg-chrome-400";
                const isActiveSlot = stats.activeMealSlot === slot;
                const left = Math.max(0, eligible - served);

                const action = isActiveSlot ? (
                  <span className="inline-flex items-center gap-1.5 text-sea-700 font-bold">
                    <span className="w-1.5 h-1.5 rounded-full bg-sea-500 animate-pulse" />
                    Scanning now
                  </span>
                ) : (
                  <button
                    onClick={() => handleSetActiveSlot(slot)}
                    disabled={!!settingSlot}
                    className="font-bold text-ink underline underline-offset-4 decoration-ink/40 hover:decoration-ink cursor-pointer disabled:opacity-50"
                  >
                    {settingSlot === slot ? "Setting..." : "Set active"}
                  </button>
                );

                return (
                  <div
                    key={slot}
                    className={`relative px-4 sm:px-5 py-3.5 md:py-4 font-mono text-xs whitespace-nowrap ${
                      isActiveSlot ? "bg-sea-500/6" : ""
                    }`}
                  >
                    {isActiveSlot && (
                      <span className="absolute left-0 inset-y-0 w-1 bg-sea-500" />
                    )}

                    {/* Desktop / tablet: single aligned row */}
                    <div className="hidden md:grid grid-cols-[13rem_1fr_7.5rem_9rem] items-center gap-6">
                      <span className="font-bold uppercase tracking-wider truncate">
                        {slotLabel(slot)}
                      </span>
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex-1 h-2 bg-ink/10 overflow-hidden">
                          <div
                            className={`h-full ${barColor} transition-all duration-500`}
                            style={{ width: `${Math.min(100, pct)}%` }}
                          />
                        </div>
                        <span className="w-9 text-right text-ink/60">{pct}%</span>
                      </div>
                      <span className="text-right">
                        <b className="font-serif text-xl font-black">{served}</b>
                        <span className="text-ink/50"> / {eligible}</span>
                      </span>
                      <span className="text-right text-[11px]">{action}</span>
                    </div>

                    {/* Phone: compact row */}
                    <div className="md:hidden">
                      <div className="flex items-center justify-between gap-3">
                        <span className="font-bold uppercase tracking-wider truncate">
                          {slotLabel(slot)}
                        </span>
                        <span className="shrink-0 font-bold">
                          {served}
                          <span className="font-normal text-ink/50">
                            {" "}
                            / {eligible} · {pct}%
                          </span>
                        </span>
                      </div>
                      <div className="mt-2 h-1.5 bg-ink/10 overflow-hidden">
                        <div
                          className={`h-full ${barColor} transition-all duration-500`}
                          style={{ width: `${Math.min(100, pct)}%` }}
                        />
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-3 text-[11px]">
                        <span className="text-ink/60">{left} left</span>
                        {action}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* ── Tabbed Section ── */}
        <div
          className={`bg-surface border-2 border-ink shadow-[6px_6px_0px_0px_var(--color-ink)] ${
            tab === "overview" ? "hidden lg:block" : "block"
          }`}
        >
          {/* Tab Nav (desktop; phones use the bottom tab bar) */}
          <div className="hidden lg:flex border-b-2 border-ink">
            {desktopTabs.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`px-5 py-3 font-mono text-xs uppercase font-bold tracking-wider border-r-2 border-ink cursor-pointer transition-colors ${
                  cardTab === t.id
                    ? "bg-ink text-paper"
                    : "bg-paper text-ink hover:bg-surface"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="p-4 sm:p-6">
            {/* ── AUDIT TRAIL ── */}
            {cardTab === "activity" && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-serif text-xl font-bold text-ink">
                      Recent Scan Audit Trail
                    </h3>
                    <p className="font-mono text-xs text-ink/70 mt-1">
                      Live stream of meal redemption attempts (latest{" "}
                      {stats.recentLogs.length}).
                    </p>
                  </div>
                  <button
                    onClick={fetchStats}
                    className="shrink-0 inline-flex items-center gap-1.5 font-mono font-bold text-xs uppercase tracking-wider whitespace-nowrap underline underline-offset-4 decoration-2 cursor-pointer text-ink hover:text-sea-700"
                  >
                    <FaRotateRight
                      className={`w-3 h-3 ${refreshing ? "animate-spin" : ""}`}
                    />
                    Refresh
                  </button>
                </div>

                <div className={tableWrap}>
                  <table className="w-full text-left font-mono text-xs">
                    <thead className={thead}>
                      <tr className="whitespace-nowrap">
                        <th className="p-2.5">Time</th>
                        <th className="p-2.5">Status</th>
                        <th className="p-2.5">Participant</th>
                        <th className="p-2.5">Slot</th>
                        <th className="p-2.5 hidden md:table-cell">Volunteer</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-ink/20">
                      {stats.recentLogs.length === 0 ? (
                        <tr>
                          <td
                            colSpan={5}
                            className="p-6 text-center text-ink/60 italic"
                          >
                            No scans recorded yet.
                          </td>
                        </tr>
                      ) : (
                        stats.recentLogs.map((log) => (
                          <tr
                            key={log._id}
                            className="hover:bg-surface/50 whitespace-nowrap"
                          >
                            <td className="p-2.5 text-ink/70">{time(log.ts)}</td>
                            <td className="p-2.5">
                              {log.success ? (
                                <span className="text-sea-700 font-bold">✓ Served</span>
                              ) : (
                                <span className="text-red-700 font-bold capitalize">
                                  ✕{" "}
                                  {(REASON_LABELS[log.reason ?? ""] ??
                                    log.reason ??
                                    "denied").toLowerCase()}
                                </span>
                              )}
                            </td>
                            <td className="p-2.5 font-bold text-ink max-w-0 w-full truncate">
                              {log.name || log.pid || "—"}
                            </td>
                            <td className="p-2.5 text-ink/80">
                              {log.slot && log.slot !== "—"
                                ? slotShort(log.slot)
                                : "—"}
                            </td>
                            <td className="p-2.5 text-ink/60 hidden md:table-cell">
                              @{log.volunteer}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* ── MEAL ROSTER ── */}
            {cardTab === "roster" && (
              <div className="space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
                  <div className="flex items-start justify-between gap-4 min-w-0">
                    <div className="min-w-0">
                      <h3 className="font-serif text-xl font-bold text-ink">
                        Meal Roster
                      </h3>
                      <p className="font-mono text-xs text-ink/70 mt-1">
                        Who has been served and who is remaining, by slot and
                        category.
                      </p>
                    </div>
                    <a
                      href={exportUrl}
                      download
                      className="lg:hidden shrink-0 mt-1.5 inline-flex items-center gap-1.5 font-mono font-bold text-xs uppercase tracking-wider whitespace-nowrap underline underline-offset-4 decoration-2 text-ink hover:text-sea-700"
                      title="Download the filtered roster as CSV"
                    >
                      <FaDownload className="w-3 h-3" /> Export CSV
                    </a>
                  </div>

                  {/* search + Filters (+ export on desktop) */}
                  <div className="flex items-center gap-2 lg:shrink-0">
                    <div className="relative flex-1 lg:flex-none lg:w-72 min-w-0">
                      <FaMagnifyingGlass className="absolute left-3 top-1/2 -translate-y-1/2 w-3 h-3 text-ink/40 pointer-events-none" />
                      <input
                        type="search"
                        value={rosterSearch}
                        onChange={(e) => setRosterSearch(e.target.value)}
                        placeholder="Search name or PID..."
                        className="w-full h-10 pl-8 pr-3 bg-paper border-2 border-ink font-mono text-xs focus:outline-none focus:ring-2 focus:ring-sea-500"
                      />
                    </div>
                    <button
                      onClick={() => setFiltersOpen(true)}
                      className={`relative shrink-0 h-10 px-3 inline-flex items-center gap-1.5 border-2 border-ink font-mono font-bold text-xs uppercase cursor-pointer transition-colors ${
                        activeFilterCount > 0
                          ? "bg-ink text-paper"
                          : "bg-paper text-ink hover:bg-surface"
                      }`}
                    >
                      <FaSliders className="w-3 h-3" />
                      Filters
                      {activeFilterCount > 0 && <span>({activeFilterCount})</span>}
                    </button>
                    <a
                      href={exportUrl}
                      download
                      className="hidden lg:inline-flex shrink-0 ml-3 items-center gap-1.5 font-mono font-bold text-xs uppercase tracking-wider whitespace-nowrap underline underline-offset-4 decoration-2 text-ink hover:text-sea-700"
                      title="Download the filtered roster as CSV"
                    >
                      <FaDownload className="w-3 h-3" /> Export CSV
                    </a>
                  </div>
                </div>

                {/* Current filters + counts, as plain text */}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs">
                  <span className="text-ink/70 whitespace-nowrap">
                    <b className="text-ink">{slotLabel(activeRosterSlot)}</b>
                    {rosterCat !== "ALL" && <> · {catName(rosterCat)}</>}
                    {rosterStatus !== "all" && (
                      <> · {rosterStatus === "served" ? "Served" : "Remaining"}</>
                    )}
                    {activeFilterCount > 0 && (
                      <button
                        onClick={() => {
                          setRosterCat("ALL");
                          setRosterStatus("all");
                        }}
                        className="ml-2 underline text-ink/60 hover:text-ink cursor-pointer"
                      >
                        clear
                      </button>
                    )}
                  </span>
                  <span className="whitespace-nowrap">
                    <b className="text-sea-700">✓ {servedCount}</b>{" "}
                    <span className="text-ink/60">served</span>
                  </span>
                  <span className="whitespace-nowrap">
                    <b className="text-ink">○ {remainingCount}</b>{" "}
                    <span className="text-ink/60">remaining</span>
                  </span>
                  <span className="whitespace-nowrap text-ink/60">
                    {rosterList.length} shown
                  </span>
                </div>

                <div className={tableWrap}>
                  <table className="w-full text-left font-mono text-xs">
                    <thead className={thead}>
                      <tr className="whitespace-nowrap">
                        <th className="p-2.5 w-8">#</th>
                        <th className="p-2.5">Name</th>
                        <th className="p-2.5">Category</th>
                        <th className="p-2.5">Status</th>
                        <th className="p-2.5 hidden sm:table-cell">Claimed At</th>
                        <th className="p-2.5 hidden md:table-cell">By</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-ink/20">
                      {rosterList.length === 0 ? (
                        <tr>
                          <td
                            colSpan={6}
                            className="p-6 text-center text-ink/60 italic"
                          >
                            No participants found.
                          </td>
                        </tr>
                      ) : (
                        rosterList.map((p, idx) => (
                          <tr
                            key={p.userId}
                            className={`whitespace-nowrap ${
                              p.served ? "bg-sea-500/5" : "hover:bg-surface/50"
                            }`}
                          >
                            <td className="p-2.5 text-ink/40">{idx + 1}</td>
                            <td className="p-2.5 font-bold text-ink max-w-0 w-full truncate">
                              {p.name}
                            </td>
                            <td className="p-2.5">
                              <span
                                className="font-bold"
                                title={(p.categories ?? [])
                                  .map(
                                    (c) =>
                                      CATEGORIES[c as keyof typeof CATEGORIES]
                                        ?.role ?? c,
                                  )
                                  .join(", ")}
                              >
                                {p.categories?.[0] ?? "—"}
                              </span>
                              {(p.categories?.length ?? 0) > 1 && (
                                <span className="ml-1 text-[10px] text-ink/50">
                                  +{p.categories.length - 1}
                                </span>
                              )}
                            </td>
                            <td className="p-2.5">
                              {p.served ? (
                                <span className="text-sea-700 font-bold">✓ Served</span>
                              ) : (
                                <span className="text-ink/60">○ <span className="sm:hidden">Left</span><span className="hidden sm:inline">Remaining</span></span>
                              )}
                            </td>
                            <td className="p-2.5 text-ink/60 hidden sm:table-cell">
                              {p.served ? time(p.claimedAt) : "—"}
                            </td>
                            <td className="p-2.5 text-ink/50 hidden md:table-cell">
                              {p.claimedBy ? `@${p.claimedBy}` : "—"}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* ── VOLUNTEERS ── */}
            {cardTab === "volunteers" && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
                <div className="space-y-5">
                  <div>
                    <h3 className="font-serif text-xl font-bold text-ink">
                      Add Volunteer
                    </h3>
                    <p className="font-mono text-xs text-ink/70 mt-1">
                      Add volunteers with secure passwords to access the
                      scanner.
                    </p>
                  </div>

                  <form onSubmit={handleCreateVolunteer} className="space-y-4">
                    <div>
                      <label className="block font-mono text-xs uppercase font-bold text-ink mb-1">
                        Volunteer Name
                      </label>
                      <input
                        type="text"
                        value={newVolName}
                        onChange={(e) => setNewVolName(e.target.value)}
                        placeholder="e.g. rahul"
                        autoCapitalize="none"
                        autoCorrect="off"
                        required
                        className="w-full px-3 py-2 bg-paper border-2 border-ink font-mono text-xs focus:outline-none focus:ring-2 focus:ring-sea-500"
                      />
                    </div>

                    <div>
                      <label className="block font-mono text-xs uppercase font-bold text-ink mb-1">
                        Password (min 8 chars)
                      </label>
                      <input
                        type="password"
                        value={newVolPass}
                        onChange={(e) => setNewVolPass(e.target.value)}
                        placeholder="••••••••••••"
                        autoComplete="new-password"
                        required
                        minLength={8}
                        className="w-full px-3 py-2 bg-paper border-2 border-ink font-mono text-xs focus:outline-none focus:ring-2 focus:ring-sea-500"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={creatingVol}
                      className="w-full py-2.5 bg-grove-600 text-paper font-mono font-bold text-xs uppercase tracking-wider border-2 border-ink shadow-[3px_3px_0px_0px_var(--color-ink)] hover:translate-x-px hover:translate-y-px hover:shadow-none transition-all disabled:opacity-50 cursor-pointer"
                    >
                      {creatingVol ? "Hashing & Saving..." : "+ Add Volunteer"}
                    </button>

                    {volStatus && (
                      <p
                        className={`font-mono text-xs p-2.5 border-2 ${
                          volStatus.startsWith("Error")
                            ? "bg-red-100 text-red-950 border-red-800"
                            : "bg-sea-500/15 text-sea-700 border-sea-500"
                        }`}
                      >
                        {volStatus}
                      </p>
                    )}
                  </form>
                </div>

                <div>
                  <h4 className="font-mono text-xs font-bold uppercase text-ink/80 mb-3">
                    Existing Volunteers ({stats.volunteers.length})
                  </h4>
                  <div className="space-y-2">
                    {stats.volunteers.map((v) => (
                      <div
                        key={v._id}
                        className="flex items-center justify-between gap-3 px-3 py-2.5 bg-paper border-2 border-ink shadow-[2px_2px_0px_0px_var(--color-ink)] font-mono text-xs whitespace-nowrap"
                      >
                        <span className="font-bold text-ink truncate">
                          👤 {v.name}
                        </span>
                        <span className="shrink-0 text-[10px] uppercase bg-surface px-2 py-0.5 border border-ink/40 text-ink/60">
                          {v.role}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── Roster filters (bottom sheet on phones, dialog on larger screens) ── */}
      {filtersOpen && tab === "roster" && (
        <div className="fixed inset-0 z-60 flex flex-col justify-end sm:justify-center sm:items-center sm:p-6">
          <button
            className="absolute inset-0 bg-ink/50"
            onClick={() => setFiltersOpen(false)}
            aria-label="Close filters"
          />
          <div
            role="dialog"
            aria-label="Roster filters"
            className="relative w-full sm:max-w-3xl bg-surface border-t-2 sm:border-2 border-ink shadow-[0_-4px_0_0_var(--color-ink)] sm:shadow-[6px_6px_0px_0px_var(--color-ink)] max-h-[85dvh] flex flex-col pb-[env(safe-area-inset-bottom)] sm:pb-0"
          >
            <div className="flex items-center justify-between px-5 h-14 border-b-2 border-ink shrink-0">
              <h3 className="font-serif text-lg font-bold">Filter roster</h3>
              <button
                onClick={() => setFiltersOpen(false)}
                className="w-8 h-8 inline-flex items-center justify-center text-ink/70 hover:text-ink cursor-pointer"
                aria-label="Close"
              >
                <FaXmark className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto px-5 py-4 grid grid-cols-1 sm:grid-cols-[1.4fr_1fr_0.8fr] gap-6">
              <FilterGroup label="Meal slot">
                {SLOT_IDS.map((slot) => (
                  <FilterOption
                    key={slot}
                    active={activeRosterSlot === slot}
                    onClick={() => setRosterSlot(slot)}
                    count={`${stats.slotCounts[slot] || 0}/${stats.eligiblePerSlot[slot] || 0}`}
                  >
                    {slotLabel(slot)}
                  </FilterOption>
                ))}
              </FilterGroup>

              <FilterGroup label="Category">
                {CAT_OPTIONS.map((c) => (
                  <FilterOption
                    key={c}
                    active={rosterCat === c}
                    onClick={() => setRosterCat(c)}
                    count={catCount(c)}
                  >
                    {catName(c)}
                  </FilterOption>
                ))}
              </FilterGroup>

              <FilterGroup label="Status">
                {statusOptions.map(([id, label, n]) => (
                  <FilterOption
                    key={id}
                    active={rosterStatus === id}
                    onClick={() => setRosterStatus(id)}
                    count={n}
                  >
                    {label.replace(/^[✓○] /, "")}
                  </FilterOption>
                ))}
              </FilterGroup>
            </div>

            <div className="flex items-center justify-between gap-3 px-5 py-3 border-t-2 border-ink shrink-0">
              <button
                onClick={() => {
                  setRosterCat("ALL");
                  setRosterStatus("all");
                  setRosterSlot(null);
                }}
                className="font-mono font-bold text-xs uppercase underline text-ink/70 hover:text-ink whitespace-nowrap cursor-pointer"
              >
                Reset
              </button>
              <button
                onClick={() => setFiltersOpen(false)}
                className="h-10 px-4 bg-ink text-paper border-2 border-ink font-mono font-bold text-xs uppercase whitespace-nowrap shadow-[3px_3px_0px_0px_var(--color-ink)] hover:translate-x-px hover:translate-y-px hover:shadow-none transition-all cursor-pointer"
              >
                Show {rosterList.length} participants
              </button>
            </div>
          </div>
        </div>
      )}

      <BottomTabBar tabs={mobileTabs} active={tab} onChange={setTab} />
    </>
  );
}

/* ── Presentational helpers ───────────────────────────── */
function FilterGroup({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <FilterLabel>{label}</FilterLabel>
      <div className="mt-2 flex flex-col">{children}</div>
    </div>
  );
}

function FilterOption({
  active,
  onClick,
  count,
  children,
}: {
  active: boolean;
  onClick: () => void;
  count: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`flex items-center justify-between gap-3 py-2 font-mono text-xs text-left whitespace-nowrap cursor-pointer border-b border-ink/10 last:border-b-0 ${
        active ? "font-bold text-ink" : "text-ink/60 hover:text-ink"
      }`}
    >
      <span className="flex items-center gap-2 min-w-0">
        <span className="w-3 shrink-0">{active ? "✓" : ""}</span>
        <span className="truncate">{children}</span>
      </span>
      <span className="shrink-0 text-[10px] text-ink/50">{count}</span>
    </button>
  );
}

function FilterLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="font-mono text-[10px] uppercase font-bold tracking-wider text-ink-dim">
      {children}
    </div>
  );
}
