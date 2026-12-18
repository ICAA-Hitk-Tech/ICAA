"use client";

import { useCallback, useEffect, useState } from "react";
import { FaMagnifyingGlass } from "react-icons/fa6";
import { SLOT_IDS } from "@/constants/2027/mealSlots";
import { CATEGORIES } from "@/constants/2027/categories";
import type { AdminStatsData } from "@/lib/types";
import { dayLabel, slotDay, slotLabel } from "./format";
import Dropdown from "./Dropdown";
import ScrollArea, { STICKY_HEAD } from "./ScrollArea";
import { useToast } from "./Toasts";
import { useConfirm } from "./Confirm";

type State = "all" | "on" | "off";

interface AccessItem {
  userId: string;
  name: string;
  primaryPid: string;
  categories: string[];
  enabled: boolean;
  /** why it is off */
  reason?: "blocked" | "absent";
  /** holds the attendance category */
  gated: boolean;
  /** marked present for this slot's day */
  present: boolean;
  served: boolean;
}

interface AccessPage {
  slot: string;
  category: string | null;
  registered: number;
  on: number;
  off: number;
  blocked: number;
  absent: number;
  matched: number;
  page: number;
  pageSize: number;
  items: AccessItem[];
}

/**
 * Admin-only meal switches. Everyone registered for a slot is ON by default;
 * switching a participant OFF makes the scanner refuse them for that slot.
 * With the attendance gate on, the chosen category starts OFF each day and
 * switches ON when a volunteer marks them present.
 */
export default function MealAccess({
  activeSlot,
  attendance,
  onChanged,
}: {
  activeSlot: string;
  attendance: AdminStatsData["attendance"];
  onChanged?: () => void;
}) {
  const [slot, setSlot] = useState(activeSlot);
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [state, setState] = useState<State>("all");
  const [data, setData] = useState<AccessPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();
  const confirm = useConfirm();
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

  // Apply a new state to one row and keep the counts in step
  const applyRow = (item: AccessItem, enabled: boolean, reason?: AccessItem["reason"]) =>
    setData((d) => {
      if (!d) return d;
      const was = item.reason;
      return {
        ...d,
        on: d.on + (enabled === item.enabled ? 0 : enabled ? 1 : -1),
        off: d.off + (enabled === item.enabled ? 0 : enabled ? -1 : 1),
        blocked: d.blocked - (was === "blocked" ? 1 : 0) + (reason === "blocked" ? 1 : 0),
        absent: d.absent - (was === "absent" ? 1 : 0) + (reason === "absent" ? 1 : 0),
        items: d.items.map((i) =>
          i.userId === item.userId ? { ...i, enabled, reason } : i,
        ),
      };
    });

  async function toggle(item: AccessItem) {
    const enabled = !item.enabled;
    setPending((p) => new Set(p).add(item.userId));
    applyRow(item, enabled, enabled ? undefined : "blocked"); // optimistic
    try {
      const res = await fetch("/api/admin/meal-access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "set", slot, userId: item.userId, enabled }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error);
      // The server says what the state really is now
      const st = body.state as "on" | "blocked" | "absent" | undefined;
      if (st)
        applyRow(
          { ...item, enabled, reason: enabled ? undefined : "blocked" },
          st === "on",
          st === "on" ? undefined : st,
        );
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
      toast.error(
        `Couldn't switch ${item.name}`,
        e instanceof Error && e.message ? e.message : "Please try again.",
      );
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
    if (!data?.blocked) return;
    const ok = await confirm({
      title: `Turn ${data.blocked} back on for ${slotLabel(slot)}?`,
      message: `Everyone you switched off by hand for this meal can be served again.`,
      points: data.absent
        ? [`${data.absent} waiting for attendance stay off until they are marked present.`]
        : undefined,
      confirmLabel: "Turn back on",
    });
    if (!ok) return;
    const res = await fetch("/api/admin/meal-access", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "enable-all", slot }),
    }).catch(() => null);
    const body = res?.ok ? await res.json().catch(() => ({})) : null;
    if (body)
      toast.success(
        `${body.enabled ?? data.blocked} back on for ${slotLabel(slot)}`,
        data.absent ? `${data.absent} waiting for attendance stay off.` : undefined,
      );
    else toast.error("Couldn't undo manual offs", "Please try again.");
    onChanged?.();
    load();
  }


  const [gateBusy, setGateBusy] = useState(false);
  async function setGate(category: string | null) {
    const label = (c: string) =>
      `${CATEGORIES[c as keyof typeof CATEGORIES]?.role ?? c} (${c})`;
    const current = attendance?.category ?? null;
    const ok = await confirm(
      category
        ? {
            title: current
              ? `Move the attendance gate to ${label(category)}?`
              : `Turn on the attendance gate for ${label(category)}?`,
            points: [
              "Everyone in this category is OFF for meals until a volunteer marks them present that day.",
              "Attendance counts per day: Day 1 attendance only opens Day 1 meals.",
              ...(current ? [`${label(current)} go back to normal (manual switches still apply).`] : []),
            ],
            confirmLabel: current ? "Move gate" : "Turn on gate",
            tone: "danger",
          }
        : {
            title: `Turn off the attendance gate${current ? ` for ${label(current)}` : ""}?`,
            message:
              "Everyone in that category can be served without attendance again (unless you switched them off by hand). Attendance already marked is kept.",
            confirmLabel: "Turn off gate",
          },
    );
    if (!ok) return;
    setGateBusy(true);
    try {
      const res = await fetch("/api/admin/stats", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "set-attendance-category", category }),
      });
      if (!res.ok) throw new Error();
      onChanged?.();
      load();
      if (category)
        toast.success(
          `Attendance gate on · ${label(category)}`,
          "Their meals stay off until a volunteer marks them present that day.",
        );
      else toast.info("Attendance gate off", "Everyone's meals follow the normal switches again.");
    } catch {
      toast.error("Couldn't change the attendance gate", "Please try again.");
    } finally {
      setGateBusy(false);
    }
  }
  const gate = attendance?.category ?? data?.category ?? null;

  return (
    <div className="space-y-4">
      {/* Attendance gate */}
      <div className="pb-4 border-b-2 border-ink/15 space-y-2">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="min-w-0">
            <h4 className="font-mono text-xs font-bold uppercase tracking-wider text-ink">
              Attendance gate
            </h4>
            <p className="font-mono text-[11px] text-ink/60 mt-0.5">
              {gate
                ? "Meals stay off until a volunteer marks them present that day."
                : "Pick a category whose meals need attendance first."}
            </p>
          </div>
          <Dropdown
            label="Attendance gate category"
            value={gate ?? ""}
            disabled={gateBusy}
            onChange={(v) => setGate(v || null)}
            className="w-full sm:w-60 shrink-0"
            options={[
              { value: "", label: "Off", hint: "no attendance needed" },
              ...Object.entries(CATEGORIES).map(([code, c]) => ({
                value: code,
                label: code,
                hint: c.role,
              })),
            ]}
          />
        </div>
        {attendance && (
          <div className="flex flex-wrap gap-x-5 gap-y-1 font-mono text-xs whitespace-nowrap">
            {Object.entries(attendance.days).map(([day, c]) => (
              <span key={day}>
                <span className="text-ink/60">{dayLabel(day)}</span>{" "}
                <b className="text-sea-700">{c.present}</b>
                <span className="text-ink/60"> / {c.expected} present</span>
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="min-w-0">
          <h3 className="font-serif text-xl font-bold text-ink">Meal Access</h3>
          <p className="font-mono text-xs text-ink/70 mt-1">
            Everyone registered for a meal is ON. Switch someone OFF and the
            scanner will refuse them for that meal.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2 lg:shrink-0">
          <Dropdown
            label="Meal slot"
            value={slot}
            onChange={setSlot}
            className="w-full sm:w-52 shrink-0"
            options={SLOT_IDS.map((s) => ({
              value: s,
              label: slotLabel(s),
              badge: s === activeSlot ? "Live" : undefined,
            }))}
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
            {!!data?.absent && (
              <span className="text-ink/60">
                {" "}
                ({data.absent} awaiting attendance)
              </span>
            )}
          </span>
          {!!data?.blocked && (
            <button
              onClick={enableAll}
              className="underline underline-offset-4 text-ink/60 hover:text-ink cursor-pointer"
            >
              Undo manual offs ({data.blocked})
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
                    <RowNote p={p} day={slotDay(slot)} />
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

function RowNote({ p, day }: { p: AccessItem; day: string }) {
  const note = p.served
    ? ["Already served", "text-sea-700"]
    : p.reason === "absent"
      ? [`Waiting for attendance · ${dayLabel(day)}`, "text-ink/60"]
      : p.reason === "blocked"
        ? ["Switched off by admin", "text-red-700"]
        : p.gated && p.present
          ? [`Present · ${dayLabel(day)}`, "text-sea-700"]
          : p.gated
            ? ["Switched on by admin", "text-ink/60"]
            : null;
  return note ? (
    <div className={`text-[10px] truncate ${note[1]}`}>{note[0]}</div>
  ) : null;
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
