"use client";

import { useCallback, useEffect, useState } from "react";
import { FaMagnifyingGlass } from "react-icons/fa6";
import { SLOT_IDS } from "@/constants/2027/mealSlots";
import { slotLabel } from "./format";
import ScrollArea, { STICKY_HEAD } from "./ScrollArea";

type State = "all" | "on" | "off";

interface AccessItem {
  userId: string;
  name: string;
  primaryPid: string;
  categories: string[];
  enabled: boolean;
  served: boolean;
}

interface AccessPage {
  slot: string;
  registered: number;
  on: number;
  off: number;
  matched: number;
  page: number;
  pageSize: number;
  items: AccessItem[];
}

/**
 * Admin-only meal switches. Everyone registered for a slot is ON by default;
 * switching a participant OFF makes the scanner refuse them for that slot.
 */
export default function MealAccess({
  activeSlot,
  onChanged,
}: {
  activeSlot: string;
  onChanged?: () => void;
}) {
  const [slot, setSlot] = useState(activeSlot);
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [state, setState] = useState<State>("all");
  const [data, setData] = useState<AccessPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<Set<string>>(new Set());

  // Debounce typing so we don't query on every keystroke
  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 300);
    return () => clearTimeout(t);
  }, [query]);

  // Refetch whenever the filters change; `nonce` forces a reload after edits
  const [nonce, setNonce] = useState(0);
  const [loadedKey, setLoadedKey] = useState("");
  const key = `${slot}|${state}|${debounced}|${nonce}`;
  const loading = loadedKey !== key;
  const load = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const qs = new URLSearchParams({ slot, state, page: "1" });
        if (debounced) qs.set("q", debounced);
        const res = await fetch(`/api/admin/meal-access?${qs}`);
        if (!res.ok) throw new Error("Could not load participants");
        const json: AccessPage = await res.json();
        if (!cancelled) {
          setData(json);
          setError(null);
        }
      } catch (e) {
        if (!cancelled)
          setError(e instanceof Error ? e.message : "Could not load");
      } finally {
        if (!cancelled) setLoadedKey(key);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [key, slot, state, debounced]);

  // Next 50 when the list is scrolled near the bottom
  const [loadingMore, setLoadingMore] = useState(false);
  const hasMore = !!data && data.items.length < data.matched;
  async function loadMore() {
    if (!data || loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const qs = new URLSearchParams({ slot, state, page: String(data.page + 1) });
      if (debounced) qs.set("q", debounced);
      const res = await fetch(`/api/admin/meal-access?${qs}`);
      if (!res.ok) throw new Error();
      const next: AccessPage = await res.json();
      setData((d) => {
        if (!d) return next;
        const seen = new Set(d.items.map((i) => i.userId));
        return { ...next, items: [...d.items, ...next.items.filter((i) => !seen.has(i.userId))] };
      });
    } catch {
      setError("Could not load more");
    } finally {
      setLoadingMore(false);
    }
  }

  async function toggle(item: AccessItem) {
    const enabled = !item.enabled;
    setPending((p) => new Set(p).add(item.userId));
    // Optimistic update
    setData((d) =>
      d
        ? {
            ...d,
            on: d.on + (enabled ? 1 : -1),
            off: d.off + (enabled ? -1 : 1),
            items: d.items.map((i) =>
              i.userId === item.userId ? { ...i, enabled } : i,
            ),
          }
        : d,
    );
    try {
      const res = await fetch("/api/admin/meal-access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "set", slot, userId: item.userId, enabled }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error);
      onChanged?.();
      // Filtering by On / Off: the row no longer matches, so drop it in place
      if (state !== "all")
        setData((d) =>
          d
            ? {
                ...d,
                matched: d.matched - 1,
                items: d.items.filter((i) => i.userId !== item.userId),
              }
            : d,
        );
    } catch (e) {
      alert(e instanceof Error && e.message ? e.message : "Could not update");
      load();
    } finally {
      setPending((p) => {
        const n = new Set(p);
        n.delete(item.userId);
        return n;
      });
    }
  }

  async function enableAll() {
    if (!data?.off) return;
    if (
      !confirm(
        `Turn meal access back ON for all ${data.off} participants switched off for ${slotLabel(slot)}?`,
      )
    )
      return;
    const res = await fetch("/api/admin/meal-access", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "enable-all", slot }),
    });
    if (!res.ok) alert("Could not update");
    onChanged?.();
    load();
  }


  return (
    <div className="space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="min-w-0">
          <h3 className="font-serif text-xl font-bold text-ink">Meal Access</h3>
          <p className="font-mono text-xs text-ink/70 mt-1">
            Everyone registered for a meal is ON. Switch someone OFF and the
            scanner will refuse them for that meal.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2 lg:shrink-0">
          <select
            value={slot}
            onChange={(e) => {
              setSlot(e.target.value);
            }}
            className="w-full sm:w-auto shrink-0 h-10 px-2 bg-paper border-2 border-ink font-mono text-xs font-bold cursor-pointer focus:outline-none focus:ring-2 focus:ring-sea-500"
            aria-label="Meal slot"
          >
            {SLOT_IDS.map((s) => (
              <option key={s} value={s}>
                {slotLabel(s)}
                {s === activeSlot ? " (live)" : ""}
              </option>
            ))}
          </select>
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

      {/* Summary + state filter, plain text */}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 font-mono text-xs">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 whitespace-nowrap">
          <b className="text-ink">{slotLabel(slot)}</b>
          <span>
            <b className="text-sea-700">{data?.on ?? "–"}</b>{" "}
            <span className="text-ink/60">on</span>
          </span>
          <span>
            <b className="text-red-700">{data?.off ?? "–"}</b>{" "}
            <span className="text-ink/60">off</span>
          </span>
          {!!data?.off && (
            <button
              onClick={enableAll}
              className="underline underline-offset-4 text-ink/60 hover:text-ink cursor-pointer"
            >
              Turn everyone on
            </button>
          )}
        </div>
        <div className="flex items-center gap-4 whitespace-nowrap">
          {(["all", "on", "off"] as const).map((s) => (
            <button
              key={s}
              onClick={() => {
                setState(s);
              }}
              className={`uppercase tracking-wider cursor-pointer ${
                state === s
                  ? "font-bold text-ink underline underline-offset-4 decoration-2"
                  : "text-ink/50 hover:text-ink"
              }`}
            >
              {s === "all" ? "All" : s === "on" ? "On" : "Off"}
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
        hasMore={hasMore && !loading}
        loadingMore={loadingMore}
        onEndReached={loadMore}
        footer={
          data ? (
            <>
              Showing <b className="text-ink">{data.items.length}</b> of {data.matched}
            </>
          ) : (
            "Loading…"
          )
        }
      >
        <table className="w-full text-left font-mono text-xs">
          <thead className={STICKY_HEAD}>
            <tr className="whitespace-nowrap">
              <th className="p-2.5">Name</th>
              <th className="p-2.5 hidden sm:table-cell">PID</th>
              <th className="p-2.5">Category</th>
              <th className="p-2.5 text-right">Meal</th>
            </tr>
          </thead>
          <tbody
            className={`divide-y divide-ink/20 transition-opacity ${loading ? "opacity-60" : ""}`}
          >
            {data && data.items.length === 0 ? (
              <tr>
                <td colSpan={4} className="p-6 text-center text-ink/60 italic">
                  {debounced || state !== "all"
                    ? "No participants match."
                    : "Nobody is registered for this meal."}
                </td>
              </tr>
            ) : (
              data?.items.map((p) => (
                <tr
                  key={p.userId}
                  className={`whitespace-nowrap ${p.enabled ? "" : "bg-red-100/40"}`}
                >
                  <td className="p-2.5 max-w-0 w-full">
                    <div className="font-bold text-ink truncate">{p.name}</div>
                    {p.served && (
                      <div className="text-[10px] text-sea-700">Already served</div>
                    )}
                  </td>
                  <td className="p-2.5 text-ink/60 hidden sm:table-cell">
                    {p.primaryPid}
                  </td>
                  <td className="p-2.5 font-bold">
                    {p.categories[0] ?? "—"}
                    {p.categories.length > 1 && (
                      <span className="ml-1 font-normal text-[10px] text-ink/50">
                        +{p.categories.length - 1}
                      </span>
                    )}
                  </td>
                  <td className="p-2.5 text-right">
                    <Switch
                      on={p.enabled}
                      busy={pending.has(p.userId)}
                      onClick={() => toggle(p)}
                      label={`${p.enabled ? "Turn off" : "Turn on"} meal for ${p.name}`}
                    />
                  </td>
                </tr>
              ))
            )}
            {!data && (
              <tr>
                <td colSpan={4} className="p-6 text-center text-ink/60 animate-pulse">
                  Loading participants…
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </ScrollArea>

    </div>
  );
}

function Switch({
  on,
  busy,
  onClick,
  label,
}: {
  on: boolean;
  busy: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={busy}
      className="inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
    >
      <span
        className={`text-[10px] font-bold uppercase tracking-wider w-6 text-right ${
          on ? "text-sea-700" : "text-red-700"
        }`}
      >
        {on ? "On" : "Off"}
      </span>
      <span
        className={`relative inline-block w-10 h-6 rounded-full border-2 border-ink transition-colors ${
          on ? "bg-sea-500" : "bg-paper"
        }`}
      >
        <span
          className={`absolute top-0.5 w-4 h-4 rounded-full border-2 border-ink transition-all ${
            on ? "left-[18px] bg-paper" : "left-0.5 bg-ink/30"
          }`}
        />
      </span>
    </button>
  );
}
