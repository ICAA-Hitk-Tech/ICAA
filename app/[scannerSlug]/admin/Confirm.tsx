"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { FaTriangleExclamation, FaXmark } from "react-icons/fa6";

/**
 * "Are you sure?" dialog for the admin panel, in place of the browser's
 * confirm(). Bottom sheet on phones, centred card on larger screens.
 *
 *   const confirm = useConfirm();
 *   if (!(await confirm({ title: "Undo this meal?", confirmLabel: "Undo" }))) return;
 *
 * Esc, the ✕, Cancel or a tap outside all answer "no". For risky actions
 * (tone "danger") the Cancel button gets the focus, so Enter can't fire it
 * by accident.
 */

export interface ConfirmOptions {
  title: string;
  /** Plain sentence(s) under the title. */
  message?: ReactNode;
  /** Short facts shown as a list, e.g. what will change. */
  points?: ReactNode[];
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "default" | "danger";
}

type Ask = (o: ConfirmOptions) => Promise<boolean>;
const ConfirmContext = createContext<Ask | null>(null);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState<ConfirmOptions | null>(null);
  const resolver = useRef<((ok: boolean) => void) | null>(null);

  const ask = useCallback<Ask>((o) => {
    resolver.current?.(false); // a newer question replaces an unanswered one
    setOpen(o);
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const answer = useCallback((ok: boolean) => {
    resolver.current?.(ok);
    resolver.current = null;
    setOpen(null);
  }, []);

  return (
    <ConfirmContext.Provider value={ask}>
      {children}
      {open && <Dialog options={open} onAnswer={answer} />}
    </ConfirmContext.Provider>
  );
}

export function useConfirm(): Ask {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error("useConfirm must be used inside <ConfirmProvider>");
  return ctx;
}

function Dialog({
  options: o,
  onAnswer,
}: {
  options: ConfirmOptions;
  onAnswer: (ok: boolean) => void;
}) {
  const danger = o.tone === "danger";
  const panelRef = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<Element | null>(null);

  // Esc closes; Tab stays inside the dialog; focus goes back where it was
  useEffect(() => {
    returnFocus.current = document.activeElement;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onAnswer(false);
      } else if (e.key === "Tab" && panelRef.current) {
        const f = panelRef.current.querySelectorAll<HTMLElement>("button");
        if (!f.length) return;
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      (returnFocus.current as HTMLElement | null)?.focus?.();
    };
  }, [onAnswer]);

  return (
    <div className="fixed inset-0 z-[70] flex flex-col justify-end sm:justify-center sm:items-center sm:p-6">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Cancel"
        onClick={() => onAnswer(false)}
        className="absolute inset-0 bg-ink/50 cursor-default toast-motion"
        style={{ animation: "dialog-fade 150ms ease-out" }}
      />
      <div
        ref={panelRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby={o.message || o.points ? "confirm-body" : undefined}
        className="toast-motion relative w-full sm:max-w-md bg-paper border-t-2 sm:border-2 border-ink shadow-[0_-4px_0_0_var(--color-ink)] sm:shadow-[6px_6px_0px_0px_var(--color-ink)] pb-[env(safe-area-inset-bottom)] sm:pb-0"
        style={{ animation: "dialog-in 160ms ease-out" }}
      >
        <div className="flex items-start gap-3 px-5 pt-5">
          {danger && (
            <span className="mt-0.5 w-8 h-8 shrink-0 flex items-center justify-center border-2 border-destructive text-destructive">
              <FaTriangleExclamation className="w-3.5 h-3.5" />
            </span>
          )}
          <h3 id="confirm-title" className="flex-1 font-serif text-lg font-bold text-ink leading-snug pt-0.5">
            {o.title}
          </h3>
          <button
            type="button"
            onClick={() => onAnswer(false)}
            className="-mr-2 -mt-1 w-8 h-8 shrink-0 inline-flex items-center justify-center text-ink/60 hover:text-ink cursor-pointer"
            aria-label="Close"
          >
            <FaXmark className="w-4 h-4" />
          </button>
        </div>

        {(o.message || o.points?.length) && (
          <div id="confirm-body" className={`px-5 pt-2 space-y-3 font-mono text-xs text-ink/75 leading-relaxed ${danger ? "sm:pl-16" : ""}`}>
            {o.message && <p>{o.message}</p>}
            {o.points?.length ? (
              <ul className="space-y-1.5">
                {o.points.map((p, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="text-ink/40">→</span>
                    <span>{p}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        )}

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 px-5 pt-5 pb-5">
          <button
            type="button"
            autoFocus={danger}
            onClick={() => onAnswer(false)}
            className="h-11 sm:h-10 px-4 bg-paper text-ink border-2 border-ink font-mono text-xs font-bold uppercase tracking-wider cursor-pointer hover:bg-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-sea-500 focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
          >
            {o.cancelLabel ?? "Cancel"}
          </button>
          <button
            type="button"
            autoFocus={!danger}
            onClick={() => onAnswer(true)}
            className={`h-11 sm:h-10 px-4 border-2 border-ink font-mono text-xs font-bold uppercase tracking-wider cursor-pointer shadow-[3px_3px_0_0_var(--color-ink)] hover:translate-x-px hover:translate-y-px hover:shadow-[2px_2px_0_0_var(--color-ink)] transition-[transform,box-shadow] focus:outline-none focus-visible:ring-2 focus-visible:ring-sea-500 focus-visible:ring-offset-2 focus-visible:ring-offset-paper ${
              danger ? "bg-destructive text-paper" : "bg-grove-600 text-paper"
            }`}
          >
            {o.confirmLabel ?? "Confirm"}
          </button>
        </div>
      </div>
    </div>
  );
}
