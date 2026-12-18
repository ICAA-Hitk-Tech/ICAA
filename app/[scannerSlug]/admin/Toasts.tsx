"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  FaCheck,
  FaCircleInfo,
  FaTriangleExclamation,
  FaXmark,
} from "react-icons/fa6";

/**
 * Admin toasts: short notes that something happened (or failed), in place of
 * the browser's alert(). Flat paper/ink look with the site's hard shadow,
 * stacked bottom-right (above the tab bar on phones). They close on their own
 * after a few seconds (errors stay longer); hovering pauses the timer.
 *
 *   const toast = useToast();
 *   toast.success("Day 2 · Lunch is live", "Volunteers switch over now");
 *   toast.error("Could not update", err.message);
 */

type Tone = "success" | "error" | "info" | "warning";

interface Toast {
  id: number;
  tone: Tone;
  title: string;
  detail?: string;
  ms: number;
}

type Show = (title: string, detail?: string) => void;
interface ToastApi {
  success: Show;
  error: Show;
  info: Show;
  warning: Show;
}

const ToastContext = createContext<ToastApi | null>(null);

const DURATION: Record<Tone, number> = {
  success: 3500,
  info: 4000,
  warning: 6000,
  error: 7000,
};
const MAX_VISIBLE = 4;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setToasts((t) => t.filter((x) => x.id !== id));
  }, []);

  const push = useCallback((tone: Tone, title: string, detail?: string) => {
    const id = nextId.current++;
    setToasts((t) => {
      // The same message twice in a row: restart it instead of stacking
      const rest = t.filter((x) => !(x.title === title && x.detail === detail));
      return [...rest, { id, tone, title, detail, ms: DURATION[tone] }].slice(-MAX_VISIBLE);
    });
  }, []);

  const api = useMemo<ToastApi>(
    () => ({
      success: (t, d) => push("success", t, d),
      error: (t, d) => push("error", t, d),
      info: (t, d) => push("info", t, d),
      warning: (t, d) => push("warning", t, d),
    }),
    [push],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        className="fixed z-[60] left-3 right-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] lg:left-auto lg:right-6 lg:bottom-6 lg:w-96 flex flex-col gap-2.5 pointer-events-none"
        aria-live="polite"
        aria-relevant="additions"
      >
        {toasts.map((t) => (
          <ToastCard key={t.id} toast={t} onClose={() => dismiss(t.id)} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside <ToastProvider>");
  return ctx;
}

const STYLE: Record<Tone, { box: string; icon: typeof FaCheck; bar: string; label: string }> = {
  success: { box: "bg-paper text-ink", icon: FaCheck, bar: "bg-sea-500", label: "text-sea-700" },
  info: { box: "bg-paper text-ink", icon: FaCircleInfo, bar: "bg-ink", label: "text-ink" },
  warning: { box: "bg-chrome-400 text-ink", icon: FaTriangleExclamation, bar: "bg-ink", label: "text-ink" },
  error: { box: "bg-destructive text-paper", icon: FaXmark, bar: "bg-paper", label: "text-paper" },
};

function ToastCard({ toast, onClose }: { toast: Toast; onClose: () => void }) {
  const [paused, setPaused] = useState(false);
  const left = useRef(toast.ms);
  const startedAt = useRef(0);
  const s = STYLE[toast.tone];
  const Icon = s.icon;

  // Close when the time runs out; hovering or focusing pauses it
  useEffect(() => {
    if (paused) return;
    startedAt.current = Date.now();
    const t = setTimeout(onClose, left.current);
    return () => {
      clearTimeout(t);
      left.current -= Date.now() - startedAt.current;
    };
  }, [paused, onClose]);

  return (
    <div
      role={toast.tone === "error" ? "alert" : "status"}
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className={`toast-motion pointer-events-auto relative overflow-hidden flex items-start gap-3 pl-3 pr-2 py-3 border-2 border-ink shadow-[4px_4px_0_0_var(--color-ink)] ${s.box}`}
      style={{ animation: "toast-in 180ms ease-out" }}
    >
      <span className="mt-0.5 w-7 h-7 shrink-0 flex items-center justify-center border-2 border-current">
        <Icon className="w-3.5 h-3.5" />
      </span>
      <div className="min-w-0 flex-1 leading-tight pt-0.5">
        <div className="font-serif font-black text-[15px] break-words">{toast.title}</div>
        {toast.detail && (
          <div className="font-mono text-[11px] opacity-80 mt-1 break-words">{toast.detail}</div>
        )}
      </div>
      <button
        type="button"
        onClick={onClose}
        className="w-7 h-7 shrink-0 flex items-center justify-center hover:opacity-70 cursor-pointer"
        aria-label="Dismiss"
      >
        <FaXmark className="w-3.5 h-3.5" />
      </button>
      {/* Time left */}
      <span
        aria-hidden
        className={`toast-motion absolute left-0 bottom-0 h-[3px] w-full origin-left ${s.bar} opacity-60`}
        style={{
          animation: `toast-timer ${toast.ms}ms linear forwards`,
          animationPlayState: paused ? "paused" : "running",
        }}
      />
    </div>
  );
}
