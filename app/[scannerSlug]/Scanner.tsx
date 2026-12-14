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
} from "react-icons/fa6";
import {
  BottomTabBar,
  Card,
  CardTitle,
  type TabDef,
} from "./_components/StaffUI";

type ScannerTab = "camera" | "stats" | "search";
import { MEAL_SLOTS } from "@/constants/2027/mealSlots";
import type {
  ScanResult as Result,
  SlotStats as Stats,
  SearchUserResult as SearchUser,
} from "@/lib/types";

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
  initialSlot = MEAL_SLOTS[0].id,
}: {
  volunteer: string;
  slug: string;
  initialSlot?: string;
}) {
  const [slot, setSlot] = useState(initialSlot);
  const [result, setResult] = useState<
    (Result & { detail?: string }) | null
  >(null);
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

        if (status === "OK") {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.frequency.setValueAtTime(880, ctx.currentTime);
          gain.gain.setValueAtTime(0.25, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.2);
          osc.start();
          osc.stop(ctx.currentTime + 0.2);
        } else if (status === "ALREADY_CLAIMED") {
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
    if (status === "OK") {
      navigator.vibrate(60);
    } else if (status === "ALREADY_CLAIMED") {
      navigator.vibrate([100, 50, 100]);
    } else {
      navigator.vibrate([200, 100, 200]);
    }
  }, []);

  // Fetch slot stats
  const fetchStats = useCallback(
    async (currentSlot: string) => {
      try {
        const res = await fetch(`/api/scan/stats?slot=${currentSlot}`);
        if (res.status === 401) {
          window.location.href = `/${slug}/login`;
          return;
        }
        if (res.ok) {
          const data: Stats = await res.json();
          setStats(data);
          if (data.activeSlot && data.activeSlot !== slotRef.current) {
            setSlot(data.activeSlot);
          }
        }
      } catch {
        // ignore
      }
    },
    [slug],
  );

  useEffect(() => {
    let ignore = false;
    (async () => {
      try {
        const res = await fetch(`/api/scan/stats?slot=${slot}`);
        if (res.status === 401) {
          window.location.href = `/${slug}/login`;
          return;
        }
        if (res.ok && !ignore) {
          const data: Stats = await res.json();
          setStats(data);
          if (data.activeSlot && data.activeSlot !== slotRef.current) {
            setSlot(data.activeSlot);
          }
        }
      } catch {
        // ignore
      }
    })();
    return () => {
      ignore = true;
    };
  }, [slot, slug]);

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
        setResult({ status: "NETWORK", name: "Offline", detail: "Scanning paused" });
        return;
      }

      try {
        const res = await fetch("/api/admin/scan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, slot: slotRef.current }),
        });

        if (res.status === 401) {
          window.location.href = `/${slug}/login`;
          return;
        }

        const data: Result = await res.json();
        setResult(data);
        playSound(data.status);
        triggerVibration(data.status);
        fetchStats(slotRef.current);
      } catch {
        setResult({ status: "NETWORK" });
        playSound("NETWORK");
      }
    },
    [isOffline, slug, playSound, triggerVibration, fetchStats],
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


  const slotName = MEAL_SLOTS.find((s) => s.id === slot)?.label || slot;
  const pct =
    stats && stats.eligible > 0
      ? Math.min(100, Math.round((stats.claimed / stats.eligible) * 100))
      : 0;

  const tabs: TabDef<ScannerTab>[] = [
    { id: "camera", label: "Scan", icon: FaQrcode },
    { id: "stats", label: "Stats", icon: FaChartPie },
    { id: "search", label: "Search", icon: FaMagnifyingGlass },
  ];

  /* ── Toast (sits above the bottom tab bar on mobile) ── */
  const ToastResult = result ? (
    <div className="fixed z-50 left-3 right-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] lg:left-auto lg:right-6 lg:bottom-6 lg:w-96">
      <div
        role="status"
        className={`flex items-center gap-3 px-4 h-16 border-2 border-ink shadow-[4px_4px_0_0_var(--color-ink)] ${
          result.status === "OK"
            ? "bg-sea-500 text-paper"
            : result.status === "ALREADY_CLAIMED"
              ? "bg-chrome-400 text-ink"
              : "bg-destructive text-paper"
        }`}
      >
        <span className="w-8 h-8 shrink-0 flex items-center justify-center border-2 border-current">
          {result.status === "OK" ? (
            <FaCheck className="w-4 h-4" />
          ) : result.status === "ALREADY_CLAIMED" ? (
            <FaTriangleExclamation className="w-4 h-4" />
          ) : (
            <FaXmark className="w-4 h-4" />
          )}
        </span>
        <div className="min-w-0 flex-1 leading-tight">
          <div className="font-serif font-black text-base truncate">
            {result.name ||
              (result.status === "OK"
                ? "Participant"
                : result.status === "NETWORK"
                  ? "Connection problem"
                  : "Unknown")}
          </div>
          <div className="font-mono text-[11px] opacity-90 truncate">
            {result.status === "OK"
              ? "Approved · Serve meal"
              : result.status === "ALREADY_CLAIMED"
                ? `Already served at ${ist(result.at)}${result.by ? ` by @${result.by}` : ""}`
                : result.status === "NOT_ELIGIBLE"
                  ? "Not eligible for this meal"
                  : result.status === "BLOCKED"
                    ? "Meal turned off by admin · Do not serve"
                  : result.status === "WRONG_TIME"
                    ? "Outside serving window"
                    : result.status === "BAD_SLOT"
                      ? "Meal slot not active"
                      : result.status === "NETWORK"
                        ? result.detail || "Network error · Try again"
                        : "Invalid code · Scan again"}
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
            onClick={() => fetchStats(slot)}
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
              {(
                [
                  ["Served", stats.claimed, "text-grove-600"],
                  ["Left", stats.remaining, "text-abyss-500"],
                  ["Eligible", stats.eligible, "text-ink"],
                ] as const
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
                <span className="truncate">{slotName}</span>
                <span className="font-bold text-ink shrink-0">{pct}%</span>
              </div>
              <div className="h-1.5 bg-ink/10 overflow-hidden">
                <div
                  className="h-full bg-sea-500 transition-all duration-300"
                  style={{ width: `${pct}%` }}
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

  /* ── Manual search panel ── */
  const SearchPanel = (
    <Card>
      <CardTitle icon={FaMagnifyingGlass} title="Manual Search & Backup Claim" />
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
            const alreadyClaimed = u.claimedSlots.includes(slot);
            const blocked = u.blockedSlots?.includes(slot) ?? false;
            const eligible = u.foodSlots.includes(slot) && !blocked;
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
                        : blocked
                          ? "text-destructive"
                          : eligible
                          ? "text-grove-600"
                          : "text-destructive"
                    }`}
                  >
                    {alreadyClaimed
                      ? "Already served"
                      : blocked
                        ? "Meal turned off"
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

          {/* Slot + live progress strip */}
          <div className="flex items-center gap-2.5 px-3 sm:px-4 h-10 border-t border-ink/15 whitespace-nowrap">
            <span className="md:hidden font-mono text-[10px] uppercase tracking-wider font-bold text-ink-dim shrink-0">
              Slot:
            </span>
            <span className="md:hidden font-mono text-xs font-black uppercase truncate min-w-0">
              {slotName}
            </span>
            <span className="hidden md:inline font-mono text-[10px] uppercase tracking-wider font-bold text-ink-dim shrink-0">
              Served so far
            </span>
            <div className="flex-1 min-w-8 h-1.5 bg-ink/10 overflow-hidden">
              <div
                className="h-full bg-sea-500 transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>
            <span className="font-mono text-xs shrink-0">
              <b>{stats?.claimed ?? "–"}</b>
              <span className="text-ink-dim">/{stats?.eligible ?? "–"}</span>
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
                  <span className="truncate">Live Viewfinder Scanner</span>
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
                {isOffline ? "Offline mode active" : "Align badge QR code inside the frame"}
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
