"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { FaMagnifyingGlass, FaRotateRight } from "react-icons/fa6";
import { SLOT_IDS } from "@/constants/2027/mealSlots";
import type { AuditLogEntry, AuditLogPage } from "@/lib/types";
import { REASON_LABELS, day, dayLabel, slotLabel, slotShort, time } from "./format";
import Dropdown from "./Dropdown";
import ScrollArea, { STICKY_HEAD } from "./ScrollArea";

type Result = "all" | "ok" | "denied" | "attendance";

const POLL_MS = 10_000;

/**
 * Scan audit trail. Loads 50 rows at a time from /api/admin/logs (indexed,
 * cursor paged) and every 10s asks only for rows newer than the newest one
 * on screen, so refreshing stays cheap however long the day gets.
 */
export default function AuditLog() {
  const [slot, setSlot] = useState("");
  const [result, setResult] = useState<Result>("all");
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");

  const [items, setItems] = useState<AuditLogEntry[]>([]);
  const [counts, setCounts] = useState<AuditLogPage["counts"] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loadedKey, setLoadedKey] = useState("");
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const newestRef = useRef<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 300);
    return () => clearTimeout(t);
  }, [query]);

  const filterQs = useCallback(() => {
    const qs = new URLSearchParams();
    if (slot) qs.set("slot", slot);
    if (result !== "all") qs.set("result", result);
    if (debounced) qs.set("q", debounced);
    return qs;
  }, [slot, result, debounced]);

  const key = `${slot}|${result}|${debounced}|${nonce}`;
  const loading = loadedKey !== key;

  // First page whenever filters change (or Refresh is pressed)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/admin/logs?${filterQs()}`);
        if (res.status === 401) throw new Error("Session expired, sign in again");
        if (!res.ok) throw new Error("Could not load the audit trail");
        const page: AuditLogPage = await res.json();
        if (cancelled) return;
        setItems(page.items);
        setCounts(page.counts);
        setCursor(page.nextCursor);
        newestRef.current = page.items[0]?.ts ?? null;
        setError(null);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Could not load");
      } finally {
        if (!cancelled) setLoadedKey(key);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [key, filterQs]);

  // Live: fetch only rows newer than what we already have
  useEffect(() => {
    const id = setInterval(async () => {
      if (document.hidden) return;
      const qs = filterQs();
      if (newestRef.current) qs.set("after", newestRef.current);
      try {
        const res = await fetch(`/api/admin/logs?${qs}`);
        if (!res.ok) return;
        const page: AuditLogPage = await res.json();
        setCounts(page.counts);
        if (page.items.length) {
          newestRef.current = page.items[0].ts;
          setItems((prev) => {
            const seen = new Set(prev.map((p) => p._id));
            return [...page.items.filter((p) => !seen.has(p._id)), ...prev];
          });
        }
      } catch {
        // ignore; next tick retries
      }
    }, POLL_MS);
    return () => clearInterval(id);
  }, [filterQs]);

  async function loadMore() {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const qs = filterQs();
      qs.set("before", cursor);
      const res = await fetch(`/api/admin/logs?${qs}`);
      if (!res.ok) throw new Error();
      const page: AuditLogPage = await res.json();
      setItems((prev) => {
        const seen = new Set(prev.map((p) => p._id));
        return [...prev, ...page.items.filter((p) => !seen.has(p._id))];
      });
      setCursor(page.nextCursor);
    } catch {
      setError("Could not load more");
    } finally {
      setLoadingMore(false);
    }
  }


  const shown =
    result === "ok"
      ? counts?.ok
      : result === "denied"
        ? counts?.denied
        : result === "attendance"
          ? counts?.attendance
          : counts?.total;

  // Insert a date line whenever the day changes (lists span the 3 conference days)
  let lastDay = "";

  return (
    <div className="space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="min-w-0">
          <h3 className="font-serif text-xl font-bold text-ink">Scan Audit Trail</h3>
          <p className="font-mono text-xs text-ink/70 mt-1">
            Every scan attempt, newest first. New scans appear every 10 seconds.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 lg:shrink-0">
          <Dropdown
            label="Meal slot"
            value={slot}
            onChange={setSlot}
            className="w-full sm:w-48 shrink-0"
            options={[
              { value: "", label: "All meals" },
              ...SLOT_IDS.map((s) => ({ value: s, label: slotLabel(s) })),
            ]}
          />
          <div className="relative w-full sm:flex-1 lg:flex-none lg:w-64 min-w-0">
            <FaMagnifyingGlass className="absolute left-3 top-1/2 -translate-y-1/2 w-3 h-3 text-ink/40 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name or PID..."
              className="w-full h-10 pl-8 pr-3 bg-paper border-2 border-ink font-mono text-xs focus:outline-none focus:ring-2 focus:ring-sea-500"
            />
          </div>
        </div>
      </div>

      {/* Counts + result filter */}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 font-mono text-xs">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 whitespace-nowrap">
          <span>
            <b className="text-sea-700">{counts?.ok ?? "–"}</b>{" "}
            <span className="text-ink/60">served</span>
          </span>
          <span>
            <b className="text-red-700">{counts?.denied ?? "–"}</b>{" "}
            <span className="text-ink/60">denied</span>
          </span>
          {!!counts?.present && (
            <span>
              <b className="text-ink">{counts.present}</b>{" "}
              <span className="text-ink/60">present</span>
            </span>
          )}
          <span className="text-ink/60">{counts?.total ?? "–"} scans</span>
          <button
            onClick={() => setNonce((n) => n + 1)}
            className="inline-flex items-center gap-1.5 underline underline-offset-4 text-ink/60 hover:text-ink cursor-pointer"
          >
            <FaRotateRight className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
        <div className="flex items-center gap-4 whitespace-nowrap">
          {(["all", "ok", "denied", "attendance"] as const).map((r) => (
            <button
              key={r}
              onClick={() => setResult(r)}
              className={`uppercase tracking-wider cursor-pointer ${
                result === r
                  ? "font-bold text-ink underline underline-offset-4 decoration-2"
                  : "text-ink/50 hover:text-ink"
              }`}
            >
              {r === "all"
                ? "All"
                : r === "ok"
                  ? "Served"
                  : r === "denied"
                    ? "Denied"
                    : "Attendance"}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="p-3 bg-red-100 border-2 border-red-800 text-red-950 font-mono text-xs">
          {error}
        </div>
      )}

      <ScrollArea
        hasMore={!!cursor && !loading}
        loadingMore={loadingMore}
        onEndReached={loadMore}
        footer={
          <>
            Showing <b className="text-ink">{items.length}</b> of {shown ?? "–"}
          </>
        }
      >
        <table className="w-full text-left font-mono text-xs">
          <thead className={STICKY_HEAD}>
            <tr className="whitespace-nowrap">
              <th className="p-2.5">Time</th>
              <th className="p-2.5">Status</th>
              <th className="p-2.5">
                <span className="sm:hidden">Name</span>
                <span className="hidden sm:inline">Participant</span>
              </th>
              <th className="p-2.5">Slot</th>
              <th className="p-2.5 hidden md:table-cell">Volunteer</th>
            </tr>
          </thead>
          <tbody
            className={`divide-y divide-ink/20 transition-opacity ${loading ? "opacity-60" : ""}`}
          >
            {items.length === 0 ? (
              <tr>
                <td colSpan={5} className="p-6 text-center text-ink/60 italic">
                  {loading
                    ? "Loading…"
                    : debounced || slot || result !== "all"
                      ? "No scans match these filters."
                      : "No scans recorded yet."}
                </td>
              </tr>
            ) : (
              items.map((log) => {
                const d = day(log.ts);
                const showDay = d !== lastDay;
                lastDay = d;
                return [
                  showDay && (
                    <tr key={`day-${d}`} className="bg-surface/60">
                      <td
                        colSpan={5}
                        className="px-2.5 py-1.5 text-[10px] uppercase tracking-wider font-bold text-ink/60"
                      >
                        {d}
                      </td>
                    </tr>
                  ),
                  <tr key={log._id} className="hover:bg-surface/50 whitespace-nowrap">
                    <td className="p-2.5 text-ink/70">{time(log.ts)}</td>
                    <td className="p-2.5">
                      {log.success ? (
                        <span className="text-sea-700 font-bold">
                          ✓ {log.kind === "attendance" ? "Present" : "Served"}
                        </span>
                      ) : log.reason === "ALREADY_PRESENT" ? (
                        <span className="text-ink/60 font-bold">○ Already present</span>
                      ) : (
                        <span className="text-red-700 font-bold capitalize">
                          ✕{" "}
                          {(
                            REASON_LABELS[log.reason ?? ""] ??
                            log.reason ??
                            "denied"
                          ).toLowerCase()}
                        </span>
                      )}
                    </td>
                    <td className="p-2.5 font-bold text-ink max-w-0 w-full truncate">
                      {log.name || log.pid || "—"}
                    </td>
                    <td className="p-2.5 text-ink/80">
                      {log.kind === "attendance"
                        ? `${dayLabel(log.slot)} · Att.`
                        : log.slot && log.slot !== "—"
                          ? slotShort(log.slot)
                          : "—"}
                    </td>
                    <td className="p-2.5 text-ink/60 hidden md:table-cell">
                      @{log.volunteer}
                    </td>
                  </tr>,
                ];
              })
            )}
          </tbody>
        </table>
      </ScrollArea>

    </div>
  );
}
