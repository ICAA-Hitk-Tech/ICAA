"use client";

import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { FaDownload } from "react-icons/fa6";

interface DayTabsProps {
  days: {
    day: number;
    weekday: string;
    /** "January 06, 2027" */
    date: string;
    /** "6 Jan" */
    short: string;
    /** Undefined when the file is missing: its button is not shown */
    pdf?: string;
    content: ReactNode;
  }[];
  fullPdf?: string;
}

/**
 * One tab per day in a sticky bar. The PDF downloads stay in reach: at the
 * bottom of the screen on phones, in the tab bar on wider screens.
 */
const DayTabs = ({ days, fullPdf }: DayTabsProps) => {
  const [active, setActive] = useState(days[0].day);
  // Which way the new day slides in; empty until the first switch
  const [motion, setMotion] = useState("");
  const [top, setTop] = useState<number>();
  const tabs = useRef(new Map<number, HTMLButtonElement>());
  const panels = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);

  // Open the day in the link (#day-2), or today's during the conference
  useEffect(() => {
    const pick = () => {
      const today = new Date().toLocaleDateString("en-US", {
        timeZone: "Asia/Kolkata",
        month: "long",
        day: "2-digit",
        year: "numeric",
      });
      const start =
        days.find((d) => location.hash === `#day-${d.day}`) ??
        days.find((d) => d.date === today);
      if (start) setActive(start.day);
    };
    pick();
    window.addEventListener("hashchange", pick);
    return () => window.removeEventListener("hashchange", pick);
  }, [days]);

  // Sit right under the site menu, whose height changes when its labels wrap
  useEffect(() => {
    const menu = document.querySelector("nav.fixed > div");
    if (!menu) return;
    const observer = new ResizeObserver(() =>
      setTop(Math.floor(menu.getBoundingClientRect().height) - 1),
    );
    observer.observe(menu, { box: "border-box" });
    return () => observer.disconnect();
  }, []);

  const show = (day: number) => {
    if (day === active) return;
    setMotion(day > active ? "day-in-right" : "day-in-left");
    setActive(day);
    history.replaceState(history.state, "", `#day-${day}`);
    // When scrolled into a day, start the next one from its beginning
    if (panels.current && bar.current) {
      const gap =
        panels.current.getBoundingClientRect().top -
        bar.current.getBoundingClientRect().bottom;
      if (gap < 0) window.scrollBy({ top: gap, behavior: "instant" });
    }
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const i = days.findIndex((d) => d.day === active);
    const next = days[(i + step + days.length) % days.length].day;
    show(next);
    tabs.current.get(next)?.focus({ preventScroll: true });
  };

  const index = days.findIndex((d) => d.day === active);
  const pdf = days[index].pdf;
  const button =
    "items-center justify-center gap-2 border-2 border-ink text-ink font-bold text-[13px] whitespace-nowrap transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-abyss-300";
  return (
    <>
      <div
        ref={bar}
        style={{ top }}
        className="sticky top-[61px] lg:top-[77px] z-30 bg-paper border-b border-ink/20"
      >
        <div className="max-w-5xl mx-auto px-4 md:px-6 md:flex items-center justify-between gap-6">
          <div
            role="tablist"
            aria-label="Conference days"
            onKeyDown={onKeyDown}
            className="relative grid grid-cols-3 [--gap:0rem] md:[--gap:2rem] lg:[--gap:2.5rem] gap-x-(--gap)"
          >
            <span
              aria-hidden
              style={{
                transform: `translateX(calc(${index} * (100% + var(--gap))))`,
              }}
              className="absolute left-0 -bottom-px h-1 w-[calc((100%-2*var(--gap))/3)] bg-chrome-400 transition-transform duration-300 ease-out motion-reduce:transition-none"
            />
            {days.map(({ day, weekday, short }) => (
              <button
                key={day}
                ref={(el) => {
                  if (el) tabs.current.set(day, el);
                }}
                type="button"
                role="tab"
                id={`tab-day-${day}`}
                aria-selected={active === day}
                aria-controls={`panel-day-${day}`}
                tabIndex={active === day ? 0 : -1}
                onClick={() => show(day)}
                className={`relative flex flex-col md:flex-row items-center md:items-baseline gap-x-2 gap-y-1.5 py-3.5 md:py-6 whitespace-nowrap cursor-pointer transition-colors duration-300 focus-visible:outline-2 focus-visible:outline-abyss-300 ${
                  active === day ? "text-ink" : "text-ink-dim hover:text-ink"
                }`}
              >
                <span className="font-serif text-xl md:text-lg leading-none">
                  Day {day}
                </span>
                <span
                  className={`font-mono text-xs leading-none ${active === day ? "font-bold md:font-normal" : ""}`}
                >
                  <span className="md:hidden">{weekday.slice(0, 3)}, </span>
                  {short}
                </span>
              </button>
            ))}
          </div>

          {fullPdf && (
            <a
              href={fullPdf}
              download
              aria-label="Download Complete Schedule"
              className={`${button} hidden md:inline-flex shrink-0 px-4 py-2 bg-chrome-400 hover:bg-chrome-600 shadow-[3px_3px_0px_0px_var(--color-ink)] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none`}
            >
              <FaDownload className="w-3 h-3" aria-hidden />
              Complete Schedule
            </a>
          )}
        </div>
      </div>

      <div
        ref={panels}
        className={`max-w-5xl mx-auto px-4 md:px-6 min-h-screen overflow-x-clip ${pdf || fullPdf ? "" : "pb-16 md:pb-0"}`}
      >
        {days.map(({ day, content }) => (
          <div
            key={day}
            role="tabpanel"
            id={`panel-day-${day}`}
            aria-labelledby={`tab-day-${day}`}
            hidden={active !== day}
            className={motion}
          >
            {content}
          </div>
        ))}
      </div>

      {/* Phones: both downloads at the thumb, ending above the footer */}
      {(pdf || fullPdf) && (
        <div className={`md:hidden sticky bottom-0 z-30 mt-10 grid gap-2.5 px-4 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] bg-paper border-t border-ink/20 ${pdf && fullPdf ? "grid-cols-[2fr_3fr]" : ""}`}>
          {pdf && (
            <a
              href={pdf}
              download
              aria-label={`Download Day ${active} Schedule`}
              className={`${button} flex py-3 bg-surface active:bg-border`}
            >
              <FaDownload className="w-3 h-3" aria-hidden />
              Day {active}{fullPdf ? "" : " Schedule"}
            </a>
          )}
          {fullPdf && (
            <a
              href={fullPdf}
              download
              aria-label="Download Complete Schedule"
              className={`${button} flex py-3 bg-chrome-400 active:bg-chrome-600`}
            >
              <FaDownload className="w-3 h-3" aria-hidden />
              Complete Schedule
            </a>
          )}
        </div>
      )}
    </>
  );
};

export default DayTabs;
