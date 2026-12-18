"use client";

import type { ReactNode, ComponentType } from "react";

/* Shared building blocks for the staff app (scanner + admin).
 * App-style tab bar at the bottom on phones; cards + chip rows used on all sizes.
 * Every text element is single-line (truncate / whitespace-nowrap). */

export interface TabDef<T extends string> {
  id: T;
  label: string;
  icon: ComponentType<{ className?: string }>;
  badge?: string | number;
}

/** Fixed bottom navigation shown below `lg`. */
export function BottomTabBar<T extends string>({
  tabs,
  active,
  onChange,
}: {
  tabs: TabDef<T>[];
  active: T;
  onChange: (id: T) => void;
}) {
  return (
    <nav
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-ink border-t-2 border-ink pb-[env(safe-area-inset-bottom)]"
      aria-label="Sections"
    >
      <div
        className="relative grid h-16"
        style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
      >
        {/* One marker that slides to the active tab */}
        <span
          aria-hidden
          className="absolute top-0 h-1 w-10 -translate-x-1/2 bg-chrome-400 transition-[left] duration-300 ease-[cubic-bezier(0.2,0.7,0.2,1)] motion-reduce:transition-none"
          style={{
            left: `${((Math.max(0, tabs.findIndex((t) => t.id === active)) + 0.5) * 100) / tabs.length}%`,
          }}
        />
        {tabs.map((t) => {
          const isActive = t.id === active;
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onChange(t.id)}
              aria-current={isActive ? "page" : undefined}
              className={`relative flex flex-col items-center justify-center gap-1 min-w-0 cursor-pointer transition-colors duration-200 ${
                isActive ? "text-chrome-400" : "text-paper/60 active:text-paper"
              }`}
            >
              <span className="relative">
                <Icon
                  className={`w-5 h-5 transition-transform duration-200 motion-reduce:transition-none ${isActive ? "-translate-y-px scale-110" : ""}`}
                />
                {t.badge !== undefined && t.badge !== 0 && (
                  <span className="absolute -top-1.5 -right-3 min-w-4 h-4 px-1 bg-chrome-400 text-ink font-mono font-bold text-[9px] leading-4 text-center border border-ink">
                    {t.badge}
                  </span>
                )}
              </span>
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider truncate max-w-full px-1">
                {t.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

/** Horizontally scrollable single-line chip row (never wraps). */
export function ChipRow({ children }: { children: ReactNode }) {
  return (
    <div className="-mx-3 px-3 sm:mx-0 sm:px-0 pb-1 overflow-x-auto no-scrollbar">
      <div className="flex gap-2 w-max">{children}</div>
    </div>
  );
}

export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`bg-surface border-2 border-ink shadow-[4px_4px_0_0_var(--color-ink)] ${className}`}
    >
      {children}
    </section>
  );
}

export function CardTitle({
  icon: Icon,
  title,
  right,
}: {
  icon?: ComponentType<{ className?: string }>;
  title: string;
  right?: ReactNode;
}) {
  return (
    <div className="flex items-center gap-2 px-3 sm:px-4 h-11 border-b-2 border-ink/15">
      {Icon && <Icon className="w-3.5 h-3.5 text-abyss-500 shrink-0" />}
      <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-ink truncate flex-1 min-w-0">
        {title}
      </h2>
      {right && <div className="flex items-center gap-2 shrink-0">{right}</div>}
    </div>
  );
}
