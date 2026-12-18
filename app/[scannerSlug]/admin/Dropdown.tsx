"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { FaCheck, FaChevronDown } from "react-icons/fa6";

export type DropdownOption = {
  value: string;
  label: string;
  /** Small grey text after the label, e.g. a role name. */
  hint?: string;
  /** Small tag on the right, e.g. "Live". */
  badge?: string;
};

/**
 * The one dropdown used on the admin page, in place of the browser's own
 * select (which looks different on every phone and ignores the site style).
 *
 * Flat paper/ink look with the site's hard shadow; the chosen option gets a
 * tick. Works by mouse, touch and keyboard (arrows, Home/End, Enter, Esc,
 * and typing a letter jumps to it).
 */
export default function Dropdown({
  value,
  options,
  onChange,
  label,
  disabled = false,
  className = "",
}: {
  value: string;
  options: DropdownOption[];
  onChange: (value: string) => void;
  /** Accessible name, also shown as a small caption inside the button. */
  label: string;
  disabled?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const id = useId();

  const selectedIndex = Math.max(0, options.findIndex((o) => o.value === value));
  const selected = options[selectedIndex];

  // Close when clicking or tapping anywhere else
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  // Keep the highlighted option in view while using the keyboard
  useEffect(() => {
    if (!open) return;
    listRef.current
      ?.querySelector<HTMLElement>(`[data-index="${active}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  const show = () => {
    setActive(selectedIndex);
    setOpen(true);
  };

  const choose = (i: number) => {
    const o = options[i];
    setOpen(false);
    buttonRef.current?.focus();
    if (o && o.value !== value) onChange(o.value);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (disabled) return;
    const last = options.length - 1;
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        if (!open) show();
        else setActive((i) => Math.min(last, i + 1));
        break;
      case "ArrowUp":
        e.preventDefault();
        if (!open) show();
        else setActive((i) => Math.max(0, i - 1));
        break;
      case "Home":
        if (open) {
          e.preventDefault();
          setActive(0);
        }
        break;
      case "End":
        if (open) {
          e.preventDefault();
          setActive(last);
        }
        break;
      case "Enter":
      case " ":
        e.preventDefault();
        if (open) choose(active);
        else show();
        break;
      case "Escape":
        if (open) {
          e.preventDefault();
          setOpen(false);
        }
        break;
      case "Tab":
        setOpen(false);
        break;
      default:
        if (e.key.length === 1 && /\S/.test(e.key)) {
          const k = e.key.toLowerCase();
          const from = open ? active : selectedIndex;
          const order = [...options.slice(from + 1), ...options.slice(0, from + 1)];
          const hit = order.find((o) => o.label.toLowerCase().startsWith(k));
          if (hit) {
            const i = options.indexOf(hit);
            if (open) setActive(i);
            else if (hit.value !== value) onChange(hit.value);
          }
        }
    }
  };

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKeyDown}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-label={`${label}: ${selected?.label ?? ""}`}
        className={`group w-full h-10 pl-3 pr-2 flex items-center gap-2 text-left bg-paper border-2 border-ink font-mono text-xs cursor-pointer transition-[box-shadow,transform] focus:outline-none focus-visible:ring-2 focus-visible:ring-sea-500 disabled:opacity-50 disabled:cursor-not-allowed ${
          open
            ? "shadow-[3px_3px_0_0_var(--color-ink)] -translate-x-px -translate-y-px"
            : "hover:shadow-[2px_2px_0_0_var(--color-ink)]"
        }`}
      >
        <span className="flex-1 min-w-0 truncate">
          <span className="font-bold text-ink">{selected?.label}</span>
          {selected?.hint && <span className="text-ink/50"> · {selected.hint}</span>}
        </span>
        {selected?.badge && <Badge text={selected.badge} />}
        <FaChevronDown
          className={`w-2.5 h-2.5 shrink-0 text-ink/70 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <ul
          ref={listRef}
          id={`${id}-list`}
          role="listbox"
          aria-label={label}
          aria-activedescendant={`${id}-opt-${active}`}
          className="absolute z-40 left-0 right-0 sm:right-auto sm:min-w-full mt-1.5 max-h-72 overflow-y-auto no-scrollbar bg-paper border-2 border-ink shadow-[4px_4px_0_0_var(--color-ink)] py-1"
        >
          {options.map((o, i) => {
            const isSel = i === selectedIndex;
            const isActive = i === active;
            return (
              <li
                key={o.value}
                id={`${id}-opt-${i}`}
                data-index={i}
                role="option"
                aria-selected={isSel}
                onPointerEnter={() => setActive(i)}
                onClick={() => choose(i)}
                className={`flex items-center gap-2 px-3 py-2.5 sm:py-2 font-mono text-xs whitespace-nowrap cursor-pointer select-none ${
                  isActive ? "bg-sea-500/15" : ""
                } ${isSel ? "text-sea-700" : "text-ink"}`}
              >
                <FaCheck className={`w-2.5 h-2.5 shrink-0 ${isSel ? "opacity-100" : "opacity-0"}`} />
                <span className="flex-1">
                  <span className={isSel ? "font-bold" : "font-semibold"}>{o.label}</span>
                  {o.hint && <span className="text-ink/50"> · {o.hint}</span>}
                </span>
                {o.badge && <Badge text={o.badge} />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Badge({ text }: { text: string }) {
  return (
    <span className="shrink-0 inline-flex items-center gap-1 px-1.5 py-px border border-grove-600 text-grove-600 text-[9px] font-bold uppercase tracking-wider">
      <span className="w-1.5 h-1.5 rounded-full bg-grove-600" />
      {text}
    </span>
  );
}
