"use client";

import {
  useEffect,
  useRef,
  useState,
  useCallback,
  useSyncExternalStore,
} from "react";
import {
  FaQrcode,
  FaMagnifyingGlass,
  FaVolumeHigh,
  FaVolumeXmark,
  FaBolt,
  FaRightFromBracket,
  FaUtensils,
  FaCheck,
  FaTriangleExclamation,
  FaXmark,
  FaCameraRotate,
  FaChartPie,
  FaRotateRight,
  FaUserCheck,
} from "react-icons/fa6";
import {
  BottomTabBar,
  Card,
  CardTitle,
  type TabDef,
} from "./_components/StaffUI";

type ScannerTab = "camera" | "stats" | "search";
import { MEAL_SLOTS } from "@/constants/2027/mealSlots";
import { dayLabel, slotDay } from "./admin/format";
import type {
  ScanResult,
  SlotStats as Stats,
  SearchUserResult as SearchUser,
  AttendanceInfo,
  AttendanceResult,
} from "@/lib/types";

type Mode = "meals" | "attendance";
type Result =
  | (ScanResult & { kind?: "meal"; detail?: string })
  | (AttendanceResult & { kind: "attendance"; detail?: string });

/** Toast tone/title/subtitle for any scan or attendance result. */
function describe(r: Result): { tone: "ok" | "warn" | "bad"; text: string } {
  const at = (iso?: string, by?: string) =>
    `${ist(iso)}${by ? ` by @${by}` : ""}`;
  if (r.kind === "attendance") {
    switch (r.status) {
      case "PRESENT":
        return { tone: "ok", text: "Marked present · Meals on for today" };
      case "ALREADY_PRESENT":
        return { tone: "warn", text: `Already marked at ${at(r.at, r.by)}` };
      case "NOT_GATED":
        return { tone: "warn", text: "No attendance needed for this person" };
      case "NO_MEAL_DAY":
        return {
          tone: "bad",
          text: `No meal on ${dayLabel(r.day ?? "")} · ${
            r.mealDays?.length
              ? `Meals on ${r.mealDays.map(dayLabel).join(", ")}`
              : "No meals registered"
          }`,
        };
      case "NO_GATE":
        return { tone: "bad", text: "Attendance is switched off by admin" };
      case "NETWORK":
        return { tone: "bad", text: r.detail || "Network error · Try again" };
      default:
        return { tone: "bad", text: "Invalid code · Scan again" };
    }
  }
  switch (r.status) {
    case "OK":
      return { tone: "ok", text: "Approved · Serve meal" };
    case "ALREADY_CLAIMED":
      return { tone: "warn", text: `Already served at ${at(r.at, r.by)}` };
    case "NOT_ELIGIBLE":
      return { tone: "bad", text: "Not eligible for this meal" };
    case "BLOCKED":
      return { tone: "bad", text: "Not eligible for this meal" };
    case "NO_ATTENDANCE":
      return { tone: "bad", text: "Attendance not marked; Do not serve" };
    case "MEAL_OFF":
      return { tone: "bad", text: "No meal is live; Do not serve" };
    case "MEAL_CHANGED":
      return { tone: "warn", text: "Live meal changed; Scan again" };
    case "BAD_SLOT":
      return { tone: "bad", text: "Meal slot not active" };
    case "NETWORK":
      return { tone: "bad", text: r.detail || "Network error; Try again" };
    default:
      return { tone: "bad", text: "Invalid code; Scan again" };
  }
}

const ist = (iso?: string) =>
  iso
    ? new Date(iso).toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Asia/Kolkata",
      })
    : "";

// Online status helper using useSyncExternalStore to avoid setState in effects
function subscribeOnline(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function getOnlineSnapshot() {
  return navigator.onLine;
}

function getServerOnlineSnapshot() {
  return true;
}

export default function Scanner({
  volunteer,
  slug,
  initialSlot,
}: {
  volunteer: string;
  slug: string;
  initialSlot: string | null;
}) {
  const [slot, setSlot] = useState(initialSlot);
  const [result, setResult] = useState<Result | null>(null);
  const [modeChoice, setMode] = useState<Mode>("meals");
  const [att, setAtt] = useState<AttendanceInfo | null>(null);
  // Attendance mode only exists while the admin has a gate category set
  const mode: Mode = att?.category ? modeChoice : "meals";
  const modeRef = useRef<Mode>(mode);
  const attRef = useRef<AttendanceInfo | null>(att);
  const isOnline = useSyncExternalStore(
    subscribeOnline,
    getOnlineSnapshot,
    getServerOnlineSnapshot,
  );
  const isOffline = !isOnline;

  const [stats, setStats] = useState<Stats | null>(null);
  const [activeTab, setActiveTab] = useState<ScannerTab>("camera");
  const [muted, setMuted] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [hasTorch, setHasTorch] = useState(false);
  const [facingMode, setFacingMode] = useState<"environment" | "user">(
    "environment",
  );

  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchUser[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  const slotRef = useRef(slot);
  const lastScan = useRef({ id: "", t: 0 });
  const audioCtxRef = useRef<AudioContext | null>(null);
  const videoTrackRef = useRef<MediaStreamTrack | null>(null);
  const scannerRef = useRef<unknown>(null);

  useEffect(() => {
    slotRef.current = slot;
  }, [slot]);
  useEffect(() => {
    modeRef.current = mode;
    attRef.current = att;
  }, [mode, att]);

  // Attendance gate info (category, day, present count)
  const fetchAttendance = useCallback(async () => {
    try {
      const res = await fetch("/api/attendance");
      if (res.ok) setAtt(await res.json());
    } catch {
      // ignore
    }
  }, []);
  useEffect(() => {
    let stop = false;
    const tick = async () => {
      if (stop) return;
      try {
        const res = await fetch("/api/attendance");
        if (res.ok && !stop) setAtt(await res.json());
      } catch {
        // ignore
      }
    };
    tick();
    const t = setInterval(tick, 20_000);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, []);

  // WebAudio Beeps
  const playSound = useCallback(
    (status: string) => {
      if (muted) return;
      try {
        if (!audioCtxRef.current) {
          const AudioContextClass =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext })
              .webkitAudioContext;
          audioCtxRef.current = new AudioContextClass();
        }
        const ctx = audioCtxRef.current;
        if (ctx.state === "suspended") ctx.resume();

        if (status === "OK" || status === "PRESENT") {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.frequency.setValueAtTime(880, ctx.currentTime);
          gain.gain.setValueAtTime(0.25, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.2);
          osc.start();
          osc.stop(ctx.currentTime + 0.2);
        } else if (
          status === "ALREADY_CLAIMED" ||
          status === "ALREADY_PRESENT" ||
          status === "NOT_GATED"
        ) {
          [0, 0.15].forEach((delay) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.frequency.setValueAtTime(320, ctx.currentTime + delay);
            gain.gain.setValueAtTime(0.3, ctx.currentTime + delay);
            gain.gain.exponentialRampToValueAtTime(
              0.01,
              ctx.currentTime + delay + 0.1,
            );
            osc.start(ctx.currentTime + delay);
            osc.stop(ctx.currentTime + delay + 0.1);
          });
        } else {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "sawtooth";
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.frequency.setValueAtTime(140, ctx.currentTime);
          gain.gain.setValueAtTime(0.35, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.35);
          osc.start();
          osc.stop(ctx.currentTime + 0.35);
        }
      } catch {
        // Audio not supported
      }
    },
    [muted],
  );

  // Haptic feedback
  const triggerVibration = useCallback((status: string) => {
    if (!navigator.vibrate) return;
    if (status === "OK" || status === "PRESENT") {
      navigator.vibrate(60);
    } else if (
      status === "ALREADY_CLAIMED" ||
      status === "ALREADY_PRESENT" ||
      status === "NOT_GATED"
    ) {
      navigator.vibrate([100, 50, 100]);
    } else {
      navigator.vibrate([200, 100, 200]);
    }
  }, []);

  // Fetch slot stats
  const fetchStats = useCallback(
    async () => {
      try {
        const res = await fetch("/api/scan/stats");
        if (res.status === 401) {
          window.location.href = `/${slug}/login`;
          return;
        }
        if (res.ok) {
          const data: Stats = await res.json();
          setStats(data);
          setSlot(data.activeSlot);
        }
      } catch {
        // ignore
      }
    },
    [slug],
  );

  useEffect(() => {
    let ignore = false;
    const tick = async () => {
      try {
        const res = await fetch("/api/scan/stats");
        if (res.status === 401) {
          window.location.href = `/${slug}/login`;
          return;
        }
        if (res.ok && !ignore) {
          const data: Stats = await res.json();
          setStats(data);
          setSlot(data.activeSlot);
        }
      } catch {
        // ignore
      }
    };
    tick();
    const t = setInterval(tick, 10_000); // follow the admin's meal switches
    return () => {
      ignore = true;
      clearInterval(t);
    };
  }, [slug]);

  // Auto-clear toast result after 6s
  useEffect(() => {
    if (!result) return;
    const t = setTimeout(() => setResult(null), 6000);
    return () => clearTimeout(t);
  }, [result]);

  // Submit scan
  const submitScan = useCallback(
    async (id: string) => {
      if (isOffline) {
        setResult({ kind: "meal", status: "NETWORK", name: "Offline", detail: "Scanning paused" });
        return;
      }

      const attendance = modeRef.current === "attendance";
      try {
        const res = await fetch(attendance ? "/api/attendance" : "/api/admin/scan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            attendance
              ? { id, day: attRef.current?.day }
              : { id, slot: slotRef.current },
          ),
        });

        if (res.status === 401) {
          window.location.href = `/${slug}/login`;
          return;
        }

        const data = await res.json();
        const r: Result = attendance
          ? { ...(data as AttendanceResult), kind: "attendance" }
          : { ...(data as ScanResult), kind: "meal" };
        setResult(r);
        playSound(r.status);
        triggerVibration(r.status);
        if (attendance) {
          fetchAttendance();
          if (r.status === "PRESENT")
            setSearchResults((list) =>
              list.map((u) =>
                u.id === id && r.day
                  ? { ...u, presentDays: [...(u.presentDays ?? []), r.day] }
                  : u,
              ),
            );
        }
        // Let the same card be scanned again straight away
        if (r.status === "MEAL_CHANGED") lastScan.current = { id: "", t: 0 };
        fetchStats();
      } catch {
        setResult(
          attendance
            ? { kind: "attendance", status: "NETWORK" }
            : { kind: "meal", status: "NETWORK" },
        );
        playSound("NETWORK");
      }
    },
    [isOffline, slug, playSound, triggerVibration, fetchStats, fetchAttendance],
  );

  // Unified camera initialization
  useEffect(() => {
    let cancelled = false;

    async function onDecode(text: string) {
      const m = text.match(/[a-f0-9]{32}/i);
      if (!m) return;
      const id = m[0].toLowerCase();
      const now = Date.now();
      if (lastScan.current.id === id && now - lastScan.current.t < 3000) return;
      lastScan.current = { id, t: now };

      await submitScan(id);
    }

    (async () => {
      try {
        const { Html5Qrcode } = await import("html5-qrcode");
        if (cancelled) return;

        const el = document.getElementById("reader");
        if (!el) return;

        const s = new Html5Qrcode("reader");
        scannerRef.current = s;
        await s.start(
          { facingMode },
          { fps: 10, qrbox: { width: 250, height: 250 } },
          onDecode,
          () => {},
        );

        try {
          const track = (
            s as unknown as { getRunningTrack: () => MediaStreamTrack }
          ).getRunningTrack();
          if (track) {
            videoTrackRef.current = track;
            const capabilities = track.getCapabilities?.() as
              | (MediaTrackCapabilities & { torch?: boolean })
              | undefined;
            if (capabilities && "torch" in capabilities) {
              setHasTorch(true);
            }
          }
        } catch {
          // ignore
        }
      } catch {
        setResult({
          kind: "meal",
          status: "NETWORK",
          name: "Camera unavailable",
          detail: "Allow camera access (needs HTTPS)",
        });
      }
    })();

    return () => {
      cancelled = true;
      const s = scannerRef.current as {
        isScanning?: boolean;
        stop: () => Promise<void>;
        clear: () => void;
      } | null;
      if (s) {
        try {
          if (s.isScanning) {
            s.stop()
              .then(() => s.clear())
              .catch(() => {});
          } else {
            s.clear();
          }
        } catch {
          // ignore cleanup
        }
      }
    };
  }, [facingMode, submitScan]);

  // Torch Toggle
  const toggleTorch = async () => {
    if (!videoTrackRef.current) return;
    const nextTorch = !torchOn;
    try {
      const track = videoTrackRef.current as MediaStreamTrack & {
        applyConstraints: (constraints: {
          advanced?: Array<{ torch?: boolean }>;
        }) => Promise<void>;
      };
      await track.applyConstraints({
        advanced: [{ torch: nextTorch }],
      });
      setTorchOn(nextTorch);
    } catch {
      // not supported
    }
  };

  // Flip Camera
  const toggleCameraFacing = async () => {
    setFacingMode((prev) => (prev === "environment" ? "user" : "environment"));
  };

  // Logout
  const handleLogout = async () => {
    await fetch("/api/admin/logout", { method: "POST" });
    window.location.href = `/${slug}/login`;
  };

  // Manual search
  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim().length < 2) return;
    setIsSearching(true);
    try {
      const res = await fetch(
        `/api/admin/search?q=${encodeURIComponent(searchQuery)}`,
      );
      if (res.status === 401) {
        window.location.href = `/${slug}/login`;
        return;
      }
      if (res.ok) setSearchResults(await res.json());
    } finally {
      setIsSearching(false);
    }
  };


  const slotName = MEAL_SLOTS.find((s) => s.id === slot)?.label ?? "No meal live";
  const pct =
    stats && stats.eligible > 0
      ? Math.min(100, Math.round((stats.claimed / stats.eligible) * 100))
      : 0;

  // What the header strip and stats show in each mode
  const attPct =
    att && att.expected > 0
      ? Math.min(100, Math.round((att.present / att.expected) * 100))
      : 0;
  const shownPct = mode === "attendance" ? attPct : pct;
  const headLabel =
    mode === "attendance" && att
      ? `Attendance · ${att.dayLabel} · ${att.category}`
      : slotName;

  const tabs: TabDef<ScannerTab>[] = [
    { id: "camera", label: "Scan", icon: FaQrcode },
    { id: "stats", label: "Stats", icon: FaChartPie },
    { id: "search", label: "Search", icon: FaMagnifyingGlass },
  ];

  /* ── Toast (sits above the bottom tab bar on mobile) ── */
  const toast = result ? describe(result) : null;
  const ToastResult = result && toast ? (
    <div className="fixed z-50 left-3 right-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] lg:left-auto lg:right-6 lg:bottom-6 lg:w-96">
      <div
        role="status"
        className={`flex items-center gap-3 px-4 h-16 border-2 border-ink shadow-[4px_4px_0_0_var(--color-ink)] ${
          toast.tone === "ok"
            ? "bg-sea-500 text-paper"
            : toast.tone === "warn"
              ? "bg-chrome-400 text-ink"
              : "bg-destructive text-paper"
        }`}
      >
        <span className="w-8 h-8 shrink-0 flex items-center justify-center border-2 border-current">
          {toast.tone === "ok" ? (
            <FaCheck className="w-4 h-4" />
          ) : toast.tone === "warn" ? (
            <FaTriangleExclamation className="w-4 h-4" />
          ) : (
            <FaXmark className="w-4 h-4" />
          )}
        </span>
        <div className="min-w-0 flex-1 leading-tight">
          <div className="font-serif font-black text-base truncate">
            {result.name ||
              (toast.tone === "ok"
                ? "Participant"
                : result.status === "NETWORK"
                  ? "Connection problem"
                  : "Unknown")}
          </div>
          <div className="font-mono text-[11px] opacity-90 truncate">
            {toast.text}
          </div>
        </div>
        <button
          onClick={() => setResult(null)}
          className="w-8 h-8 shrink-0 flex items-center justify-center hover:opacity-75 cursor-pointer"
          aria-label="Dismiss"
        >
          <FaXmark className="w-4 h-4" />
        </button>
      </div>
    </div>
  ) : null;

  /* ── Stats panel ── */
  const StatsPanel = (
    <Card>
      <CardTitle
        icon={FaChartPie}
        title="Headcount Metrics"
        right={
          <button
            onClick={() => fetchStats()}
            className="w-8 h-8 inline-flex items-center justify-center hover:bg-ink/5 cursor-pointer"
            aria-label="Refresh stats"
          >
            <FaRotateRight className="w-3 h-3" />
          </button>
        }
      />
      <div className="p-3 sm:p-4 space-y-4">
        {stats ? (
          <>
            <div className="grid grid-cols-3 divide-x divide-ink/15">
              {(mode === "attendance" && att
                ? ([
                    ["Present", att.present, "text-grove-600"],
                    ["Waiting", Math.max(0, att.expected - att.present), "text-abyss-500"],
                    ["Expected", att.expected, "text-ink"],
                  ] as const)
                : ([
                    ["Served", stats.claimed, "text-grove-600"],
                    ["Left", stats.remaining, "text-abyss-500"],
                    ["Eligible", stats.eligible, "text-ink"],
                  ] as const)
              ).map(([label, n, tone]) => (
                <div
                  key={label}
                  className="px-2 py-1 text-center min-w-0"
                >
                  <div
                    className={`font-serif text-2xl sm:text-3xl font-black leading-none ${tone}`}
                  >
                    {n}
                  </div>
                  <div className="mt-1.5 font-mono text-[10px] uppercase font-bold tracking-wider text-ink-dim truncate">
                    {label}
                  </div>
                </div>
              ))}
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between font-mono text-[11px] text-ink-dim whitespace-nowrap">
                <span className="truncate">{headLabel}</span>
                <span className="font-bold text-ink shrink-0">{shownPct}%</span>
              </div>
              <div className="h-1.5 bg-ink/10 overflow-hidden">
                <div
                  className="h-full bg-sea-500 transition-all duration-300"
                  style={{ width: `${shownPct}%` }}
                />
              </div>
            </div>
          </>
        ) : (
          <p className="font-mono text-xs text-ink-dim text-center py-6 animate-pulse">
            Loading stats…
          </p>
        )}
      </div>
    </Card>
  );

  /* ── One search result in attendance mode ── */
  const AttendanceRow = ({
    u,
    day,
    dayName,
  }: {
    u: SearchUser;
    day: string;
    dayName: string;
  }) => {
    const present = u.presentDays?.includes(day) ?? false;
    const needs = u.gated ?? false;
    // Attendance only opens that day's meals; none that day = nothing to mark
    const mealToday = u.foodSlots.some((s) => slotDay(s) === day);
    const mealDays = [...new Set(u.foodSlots.map(slotDay))].sort();
    return (
      <li className="px-3 sm:px-4 py-3 font-mono text-xs space-y-1">
        <div className="flex items-center gap-2 whitespace-nowrap">
          <span className="font-sans font-bold text-sm truncate flex-1 min-w-0">
            {u.name}
          </span>
          <span className="text-[10px] text-ink-dim shrink-0">{u.primaryPid}</span>
        </div>
        <div className="text-[10px] text-ink-dim truncate">{u.roles || "—"}</div>
        <div className="flex items-center gap-2 pt-1 whitespace-nowrap">
          <span
            className={`flex-1 min-w-0 truncate text-[10px] font-bold uppercase tracking-wider ${
              present
                ? "text-grove-600"
                : needs && !mealToday
                  ? "text-destructive"
                  : needs
                    ? "text-gamboge"
                    : "text-ink-dim"
            }`}
          >
            {present
              ? `Present · ${dayName}`
              : needs && !mealToday
                ? `No meal on ${dayName}${mealDays.length ? ` · ${mealDays.map(dayLabel).join(", ")}` : ""}`
                : needs
                  ? "Not marked yet"
                  : "No attendance needed"}
          </span>
          <button
            onClick={() => submitScan(u.id)}
            disabled={present || !needs || !mealToday || isOffline}
            className="shrink-0 h-8 px-3 bg-sea-500 text-paper font-bold text-[10px] uppercase active:opacity-80 disabled:opacity-30 cursor-pointer"
          >
            Mark present
          </button>
        </div>
      </li>
    );
  };

  /* ── Manual search panel ── */
  const SearchPanel = (
    <Card>
      <CardTitle
        icon={FaMagnifyingGlass}
        title={mode === "attendance" ? "Search & Mark Present" : "Manual Search & Backup Claim"}
      />
      <div className="p-3 sm:p-4 space-y-3">
        <form onSubmit={handleSearch} className="flex gap-2">
          <input
            type="search"
            placeholder="Name or PID"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            autoCapitalize="none"
            autoCorrect="off"
            className="flex-1 min-w-0 h-11 border-2 border-ink bg-paper px-3 font-mono text-sm focus:outline-none focus:bg-white"
          />
          <button
            type="submit"
            disabled={isSearching || searchQuery.trim().length < 2}
            className="shrink-0 h-11 px-4 border-2 border-ink bg-sea-500 text-paper font-mono font-bold text-xs uppercase shadow-[2px_2px_0_0_var(--color-ink)] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none disabled:opacity-40 cursor-pointer"
          >
            {isSearching ? "…" : "Find"}
          </button>
        </form>

        <ul className="divide-y divide-ink/15 lg:max-h-96 lg:overflow-y-auto -mx-3 sm:-mx-4 border-t border-ink/15 empty:border-t-0">
          {searchResults.map((u) => {
            if (mode === "attendance" && att)
              return <AttendanceRow key={u.id} u={u} day={att.day} dayName={att.dayLabel} />;
            const inSlot = (list?: string[]) => slot !== null && (list?.includes(slot) ?? false);
            const alreadyClaimed = inSlot(u.claimedSlots);
            const blocked = inSlot(u.blockedSlots);
            const absent = inSlot(u.absentSlots);
            const eligible = inSlot(u.foodSlots) && !blocked && !absent;
            return (
              <li
                key={u.id}
                className="px-3 sm:px-4 py-3 font-mono text-xs space-y-1"
              >
                <div className="flex items-center gap-2 whitespace-nowrap">
                  <span className="font-sans font-bold text-sm truncate flex-1 min-w-0">
                    {u.name}
                  </span>
                  <span className="text-[10px] text-ink-dim shrink-0">
                    {u.primaryPid}
                  </span>
                </div>
                <div className="text-[10px] text-ink-dim truncate">
                  {u.roles || "—"}
                </div>
                <div className="flex items-center gap-2 pt-1 whitespace-nowrap">
                  <span
                    className={`flex-1 min-w-0 truncate text-[10px] font-bold uppercase tracking-wider ${
                      alreadyClaimed
                        ? "text-gamboge"
                        : blocked || absent
                          ? "text-destructive"
                          : eligible
                          ? "text-grove-600"
                          : "text-destructive"
                    }`}
                  >
                    {!slot
                      ? "No meal live"
                      : alreadyClaimed
                      ? "Already served"
                      : blocked
                        ? "Meal turned off"
                        : absent
                          ? "No attendance"
                          : eligible
                        ? "Eligible"
                        : "Not eligible"}
                  </span>
                  <button
                    onClick={() => submitScan(u.id)}
                    disabled={alreadyClaimed || !eligible || isOffline}
                    className="shrink-0 h-8 px-3 bg-sea-500 text-paper font-bold text-[10px] uppercase active:opacity-80 disabled:opacity-30 cursor-pointer"
                  >
                    Record meal
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </Card>
  );

  return (
    <>
      <div className="w-full max-w-7xl mx-auto flex flex-col px-4 sm:px-6 lg:px-8 py-2 gap-4 relative">
        {/* Offline Alert Strip */}
        {isOffline && (
          <div className="border-2 border-destructive bg-destructive text-paper p-2.5 font-mono font-bold text-center text-xs tracking-wider uppercase animate-pulse shadow-[4px_4px_0px_0px_var(--color-ink)] whitespace-nowrap">
            Offline: scanning paused
          </div>
        )}

        {/* Volunteer header card */}
        <div className="border-2 border-ink bg-surface shadow-[4px_4px_0px_0px_var(--color-ink)]">
          <div className="flex items-center justify-between gap-3 p-3 sm:p-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-ink-dim font-mono text-[10px] uppercase tracking-wider whitespace-nowrap">
                  <FaUtensils className="w-2.5 h-2.5 text-grove-600" />
                  <span>Food Desk · Operations</span>
                </div>
                <span className="font-serif font-bold text-lg sm:text-2xl text-ink leading-tight block truncate">
                  <span className="hidden sm:inline">Volunteer: </span>@
                  {volunteer}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {/* Active slot (desktop/tablet) */}
              <div className="hidden md:flex items-center gap-2 pr-3 mr-1 border-r border-ink/20 whitespace-nowrap">
                <span className="font-mono text-[10px] uppercase tracking-wider font-bold text-ink-dim">
                  Slot
                </span>
                <span className="font-mono text-xs font-black text-ink uppercase">
                  {slotName}
                </span>
              </div>
              <button
                onClick={() => setMuted(!muted)}
                className="w-9 h-9 inline-flex items-center justify-center hover:bg-ink/5 transition cursor-pointer text-ink"
                title="Toggle Sound"
                aria-label={muted ? "Unmute" : "Mute"}
              >
                {muted ? (
                  <FaVolumeXmark className="w-4 h-4 text-destructive" />
                ) : (
                  <FaVolumeHigh className="w-4 h-4 text-sea-500" />
                )}
              </button>
              <button
                onClick={handleLogout}
                className="w-9 h-9 inline-flex items-center justify-center hover:bg-ink/5 transition cursor-pointer text-red-700"
                title="Sign Out"
                aria-label="Sign out"
              >
                <FaRightFromBracket className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Mode switch: only while the admin has an attendance gate set */}
          {att?.category && (
            <div className="grid grid-cols-2 border-t border-ink/15 font-mono text-xs font-bold uppercase tracking-wider">
              {(
                [
                  ["meals", "Meals", FaUtensils],
                  ["attendance", `Attendance · ${att.category}`, FaUserCheck],
                ] as const
              ).map(([id, label, Icon]) => (
                <button
                  key={id}
                  onClick={() => {
                    setMode(id);
                    setResult(null);
                  }}
                  aria-pressed={mode === id}
                  className={`h-11 inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap border-b-[3px] ${
                    mode === id
                      ? "text-ink border-sea-500 bg-paper"
                      : "text-ink-dim border-transparent hover:text-ink"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span className="truncate">{label}</span>
                </button>
              ))}
            </div>
          )}

          {/* Slot (or attendance day) + live progress strip */}
          <div className="flex items-center gap-2.5 px-3 sm:px-4 h-10 border-t border-ink/15 whitespace-nowrap">
            {mode === "attendance" && att ? (
              <>
                <span className="font-mono text-[10px] uppercase tracking-wider font-bold text-ink-dim shrink-0">
                  {att.dayLabel}
                </span>
                <span className="hidden md:inline font-mono text-[10px] uppercase tracking-wider font-bold text-ink-dim shrink-0">
                  · {att.role} present
                </span>
              </>
            ) : (
              <>
                <span className="md:hidden font-mono text-[10px] uppercase tracking-wider font-bold text-ink-dim shrink-0">
                  Slot:
                </span>
                <span className="md:hidden font-mono text-xs font-black uppercase truncate min-w-0">
                  {slotName}
                </span>
                <span className="hidden md:inline font-mono text-[10px] uppercase tracking-wider font-bold text-ink-dim shrink-0">
                  Served so far
                </span>
              </>
            )}
            <div className="flex-1 min-w-8 h-1.5 bg-ink/10 overflow-hidden">
              <div
                className="h-full bg-sea-500 transition-all duration-300"
                style={{ width: `${shownPct}%` }}
              />
            </div>
            <span className="font-mono text-xs shrink-0">
              {mode === "attendance" && att ? (
                <>
                  <b>{att.present}</b>
                  <span className="text-ink-dim">/{att.expected}</span>
                </>
              ) : (
                <>
                  <b>{stats?.claimed ?? "–"}</b>
                  <span className="text-ink-dim">/{stats?.eligible ?? "–"}</span>
                </>
              )}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-start">
          {/* Camera: always mounted (the decoder needs #reader), hidden on mobile when another tab is open */}
          <div
            className={`lg:col-span-7 ${activeTab !== "camera" ? "hidden lg:block" : "block"}`}
          >
            <Card className="overflow-hidden shadow-[6px_6px_0px_0px_var(--color-ink)]">
              <div className="flex items-center justify-between gap-2 px-3 sm:px-4 h-12 border-b-2 border-ink/15">
                <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase text-ink whitespace-nowrap min-w-0">
                  <FaQrcode className="w-4 h-4 text-abyss-500 shrink-0" />
                  <span className="truncate">
                    {mode === "attendance" ? "Attendance Scanner" : "Live Viewfinder Scanner"}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {hasTorch && (
                    <button
                      onClick={toggleTorch}
                      className={`h-8 px-2 font-mono text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer hover:bg-ink/5 ${
                        torchOn ? "text-gamboge" : "text-ink"
                      }`}
                      aria-label="Toggle torch"
                    >
                      <FaBolt className="w-3 h-3" />
                      <span className="hidden sm:inline">
                        {torchOn ? "Torch ON" : "Torch"}
                      </span>
                    </button>
                  )}
                  <button
                    onClick={toggleCameraFacing}
                    className="h-8 px-2 text-ink font-mono text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer hover:bg-ink/5"
                    title="Switch Camera (Front / Back)"
                    aria-label="Flip camera"
                  >
                    <FaCameraRotate className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Flip Camera</span>
                  </button>
                </div>
              </div>
              <div
                id="reader"
                className="w-full bg-ink aspect-square sm:aspect-4/3 overflow-hidden [&_video]:object-cover [&_video]:h-full!"
              />
              <div className="h-10 flex items-center justify-center font-mono text-[11px] text-ink-dim uppercase tracking-wider whitespace-nowrap border-t-2 border-ink/15">
                {isOffline
                  ? "Offline mode active"
                  : mode === "attendance"
                    ? "Scan badge to mark attendance"
                    : !slot
                    ? "No meal live · Wait for the admin"
                    : "Align badge QR code inside the frame"}
              </div>
            </Card>
          </div>

          <div className="lg:col-span-5 space-y-4 lg:space-y-6">
            <div className={activeTab !== "stats" ? "hidden lg:block" : "block"}>
              {StatsPanel}
            </div>
            <div className={activeTab !== "search" ? "hidden lg:block" : "block"}>
              {SearchPanel}
            </div>
          </div>
        </div>
      </div>

      {ToastResult}
      <BottomTabBar tabs={tabs} active={activeTab} onChange={setActiveTab} />
    </>
  );
}
