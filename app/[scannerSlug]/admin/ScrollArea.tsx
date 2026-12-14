"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { FaArrowDown, FaArrowUp } from "react-icons/fa6";

/**
 * The one scrolling list box used across the admin page (roster, meal access,
 * audit trail, volunteers).
 *
 * - Fixed height; the list scrolls inside it so the page stays short.
 * - No visible scrollbar (wheel / trackpad / swipe still scroll). Instead a
 *   soft fade at the bottom and "Scroll for more" in the footer while there
 *   is more below; "Top" once you reach the end.
 * - Table headings stay pinned (use `STICKY_HEAD` on <thead>).
 * - Optional `onEndReached`: called when the end comes near, to load more.
 */
export const STICKY_HEAD =
  "sticky top-0 z-10 bg-surface text-ink font-bold [&_th]:shadow-[inset_0_-2px_0_var(--color-ink)]";

export default function ScrollArea({
  children,
  footer,
  onEndReached,
  hasMore = false,
  loadingMore = false,
  size = "lg",
}: {
  children: ReactNode;
  footer?: ReactNode;
  onEndReached?: () => void;
  hasMore?: boolean;
  loadingMore?: boolean;
  size?: "lg" | "sm";
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const onEndRef = useRef(onEndReached);

  const [atTop, setAtTop] = useState(true);
  const [atBottom, setAtBottom] = useState(true);

  useEffect(() => {
    onEndRef.current = onEndReached;
  });

  const measure = useCallback(() => {
    const box = boxRef.current;
    if (!box) return;
    const { scrollTop, scrollHeight, clientHeight } = box;
    setAtTop(scrollTop < 120);
    setAtBottom(scrollTop + clientHeight >= scrollHeight - 4);
  }, []);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    measure();
    box.addEventListener("scroll", measure, { passive: true });
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    if (box.firstElementChild) ro.observe(box.firstElementChild);
    return () => {
      box.removeEventListener("scroll", measure);
      ro.disconnect();
    };
  }, [measure]);

  // Load more when the end marker comes within 240px of view
  useEffect(() => {
    const box = boxRef.current;
    const end = endRef.current;
    if (!hasMore || !box || !end) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) onEndRef.current?.();
      },
      { root: box, rootMargin: "0px 0px 240px 0px" },
    );
    io.observe(end);
    return () => io.disconnect();
  }, [hasMore, loadingMore]);

  // More rows below (either already loaded, or still to load)
  const more = !atBottom || hasMore;

  return (
    <div className="border-2 border-ink bg-paper">
      <div className="relative">
        <div
          ref={boxRef}
          className={`no-scrollbar overflow-auto overscroll-contain ${
            size === "sm"
              ? "max-h-[40dvh] lg:max-h-[420px]"
              : "max-h-[62dvh] lg:max-h-[560px]"
          }`}
        >
          <div>
            {children}
            <div ref={endRef} className="h-px" aria-hidden />
            {loadingMore && (
              <div className="py-3 text-center font-mono text-[11px] text-ink/60 animate-pulse">
                Loading more…
              </div>
            )}
          </div>
        </div>

        {/* fade hint: there is more below */}
        <div
          aria-hidden
          className={`pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-linear-to-t from-paper to-transparent transition-opacity duration-200 ${
            more ? "opacity-100" : "opacity-0"
          }`}
        />

      </div>

      {footer !== undefined && (
        <div className="flex items-center justify-between gap-3 px-3 h-9 border-t-2 border-ink bg-surface font-mono text-[11px] text-ink/60 whitespace-nowrap">
          <span className="truncate min-w-0">{footer}</span>
          {more ? (
            <span className="shrink-0 inline-flex items-center gap-1 font-bold uppercase tracking-wider text-ink/70">
              Scroll for more
              <FaArrowDown className="w-2.5 h-2.5 animate-bounce" />
            </span>
          ) : (
            !atTop && (
              <button
                type="button"
                onClick={() =>
                  boxRef.current?.scrollTo({ top: 0, behavior: "smooth" })
                }
                className="shrink-0 inline-flex items-center gap-1 font-bold uppercase tracking-wider text-ink hover:text-sea-700 cursor-pointer"
              >
                <FaArrowUp className="w-2.5 h-2.5" />
                Top
              </button>
            )
          )}
        </div>
      )}
    </div>
  );
}
