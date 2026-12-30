"use client";

import { useCallback, useEffect, useState } from "react";
import { FaRotateRight } from "react-icons/fa6";
import type { AdminLogPage } from "@/lib/types";
import { day, slotLabel, time } from "./format";
import ScrollArea, { STICKY_HEAD } from "./ScrollArea";

/** "Anita Sen, D1_LUNCH" -> "Anita Sen, Day 1 · Lunch" */
const readable = (detail: string) =>
  detail.replace(/D\d+_[A-Z]+/g, (slot) => slotLabel(slot));

/** What admins did in the dashboard, newest first. */
export default function AdminLog() {
  const [items, setItems] = useState<AdminLogPage["items"]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (before?: string) => {
    try {
      const res = await fetch(`/api/admin/activity${before ? `?before=${before}` : ""}`);
      if (res.status === 401) throw new Error("Session expired, sign in again");
      if (!res.ok) throw new Error("Could not load the admin log");
      const page: AdminLogPage = await res.json();
      setItems((prev) => (before ? [...prev, ...page.items] : page.items));
      setCursor(page.nextCursor);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(load, 0);
    return () => clearTimeout(first);
  }, [load]);

  let lastDay = "";

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h3 className="font-serif text-xl font-bold text-ink">Admin Actions</h3>
          <p className="font-mono text-xs text-ink/70 mt-1">
            Sign-ins and changes made with the master key.
          </p>
        </div>
        <button
          onClick={() => {
            setLoading(true);
            load();
          }}
          className="shrink-0 inline-flex items-center gap-1.5 font-mono text-xs underline underline-offset-4 text-ink/60 hover:text-ink cursor-pointer"
        >
          <FaRotateRight className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="p-3 bg-red-100 border-2 border-red-800 text-red-950 font-mono text-xs">
          {error}
        </div>
      )}

      <ScrollArea
        hasMore={!!cursor && !loading}
        loadingMore={loading && items.length > 0}
        onEndReached={() => {
          if (!cursor || loading) return;
          setLoading(true);
          load(cursor);
        }}
        footer={
          <>
            Showing <b className="text-ink">{items.length}</b>
          </>
        }
      >
        <table className="w-full text-left font-mono text-xs">
          <thead className={STICKY_HEAD}>
            <tr className="whitespace-nowrap">
              <th className="p-2.5">Time</th>
              <th className="p-2.5">Action</th>
              <th className="p-2.5 hidden md:table-cell">From address</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/20">
            {items.length === 0 ? (
              <tr>
                <td colSpan={3} className="p-6 text-center text-ink/60 italic">
                  {loading ? "Loading…" : "Nothing recorded yet."}
                </td>
              </tr>
            ) : (
              items.map((it) => {
                const d = day(it.ts);
                const showDay = d !== lastDay;
                lastDay = d;
                return [
                  showDay && (
                    <tr key={`day-${d}`} className="bg-surface/60">
                      <td
                        colSpan={3}
                        className="px-2.5 py-1.5 text-[10px] uppercase tracking-wider font-bold text-ink/60"
                      >
                        {d}
                      </td>
                    </tr>
                  ),
                  <tr key={it._id} className="hover:bg-surface/50">
                    <td className="p-2.5 text-ink/70 whitespace-nowrap align-top">{time(it.ts)}</td>
                    <td className="p-2.5 w-full">
                      <span
                        className={`font-bold ${it.action === "Wrong master key" ? "text-red-700" : "text-ink"}`}
                      >
                        {it.action}
                      </span>
                      {it.detail && (
                        <span className="text-ink/70"> · {readable(it.detail)}</span>
                      )}
                    </td>
                    <td className="p-2.5 text-ink/60 whitespace-nowrap align-top hidden md:table-cell">
                      {it.ip}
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
