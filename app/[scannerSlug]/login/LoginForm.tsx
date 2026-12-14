"use client";

import { useState } from "react";
import {
  FaLock,
  FaUser,
  FaArrowRight,
  FaUtensils,
  FaEye,
  FaEyeSlash,
  FaKey,
  FaShieldHalved,
} from "react-icons/fa6";

type Mode = "volunteer" | "admin";

const inputCls =
  "w-full border-2 border-ink bg-paper px-4 py-3 pl-10 pr-11 font-mono text-sm text-ink placeholder:text-ink-ghost shadow-[2px_2px_0px_0px_var(--color-ink)] focus:outline-none focus:bg-white transition";

export default function LoginForm({
  slug,
  initialMode,
}: {
  slug: string;
  initialMode: Mode;
}) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [name, setName] = useState("");
  const [secret, setSecret] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const isVol = mode === "volunteer";

  function switchMode(m: Mode) {
    if (m === mode) return;
    setMode(m);
    setSecret("");
    setError("");
    setShow(false);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");

    try {
      const res = isVol
        ? await fetch("/api/admin/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name, password: secret }),
          })
        : await fetch("/api/admin/auth", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ key: secret }),
          });

      if (res.ok) {
        // Full navigation so the server page re-reads the new session cookie
        window.location.href = isVol ? `/${slug}` : `/${slug}/admin`;
        return;
      }
      if (res.status === 429) {
        setError("Too many failed attempts. Please wait 10 minutes.");
      } else {
        const data = await res.json().catch(() => ({}));
        setError(
          data?.error ||
            (isVol
              ? "Invalid volunteer name or password."
              : "Invalid admin master key."),
        );
      }
    } catch {
      setError("Network error. Please check your connection.");
    }
    setBusy(false);
  }

  return (
    <div className="flex-1 w-full flex items-center justify-center px-4 sm:px-6 py-8 sm:py-16">
      <div className="w-full max-w-md flex flex-col gap-6 border-2 border-ink bg-surface p-6 sm:p-8 shadow-[4px_4px_0px_0px_var(--color-ink)] sm:shadow-[6px_6px_0px_0px_var(--color-ink)]">
        {/* Header Badge & Title */}
        <div className="border-b-2 border-ink/20 pb-5">
          <div
            className={`inline-flex items-center gap-2 border-2 border-ink text-ink font-mono font-bold text-xs uppercase tracking-wider px-3 py-1 shadow-[2px_2px_0px_0px_var(--color-ink)] mb-3 whitespace-nowrap ${
              isVol ? "bg-chrome-400" : "bg-chrome-200"
            }`}
          >
            {isVol ? (
              <FaUtensils className="w-3 h-3" />
            ) : (
              <FaShieldHalved className="w-3 h-3" />
            )}
            <span>ICAA 2027 · {isVol ? "Food Desk" : "Protected Area"}</span>
          </div>
          <h1 className="font-serif text-2xl sm:text-3xl md:text-4xl font-bold text-ink leading-tight">
            {isVol ? "Meal Scanner" : "Admin Dashboard"}
          </h1>
          <p className="font-sans text-xs text-ink-dim mt-2 leading-relaxed">
            {isVol
              ? "Enter your assigned volunteer username and password to access the badge scanner."
              : "Enter the master administrator key to access the command center."}
          </p>
        </div>

        {/* Mode switch */}
        <div
          className="grid grid-cols-2 border-2 border-ink bg-paper shadow-[3px_3px_0px_0px_var(--color-ink)]"
          role="tablist"
        >
          {(
            [
              { id: "volunteer", label: "Volunteer", icon: FaUser },
              { id: "admin", label: "Admin", icon: FaKey },
            ] as const
          ).map((m, i) => {
            const Icon = m.icon;
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => switchMode(m.id)}
                className={`py-2.5 flex items-center justify-center gap-2 font-mono text-xs font-bold uppercase tracking-wider whitespace-nowrap cursor-pointer transition-colors ${
                  i === 1 ? "border-l-2 border-ink" : ""
                } ${active ? "bg-ink text-paper" : "text-ink hover:bg-surface"}`}
              >
                <Icon className="w-3 h-3" />
                {m.label}
              </button>
            );
          })}
        </div>

        {/* Form */}
        <form onSubmit={submit} className="flex flex-col gap-5">
          {isVol && (
            <div className="flex flex-col gap-2">
              <label className="font-mono text-xs font-bold text-ink uppercase tracking-wider">
                Volunteer Username
              </label>
              <div className="relative">
                <input
                  className={inputCls}
                  placeholder="e.g. rahul"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  required
                />
                <FaUser className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-dim w-3.5 h-3.5 pointer-events-none" />
              </div>
            </div>
          )}

          <div className="flex flex-col gap-2">
            <label className="font-mono text-xs font-bold text-ink uppercase tracking-wider">
              {isVol ? "Password" : "Master Key"}
            </label>
            <div className="relative">
              <input
                key={mode}
                className={inputCls}
                placeholder={isVol ? "Enter password" : "Enter admin master key..."}
                type={show ? "text" : "password"}
                value={secret}
                onChange={(e) => setSecret(e.target.value)}
                autoComplete={isVol ? "current-password" : "off"}
                autoFocus={!isVol}
                required
              />
              {isVol ? (
                <FaLock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-dim w-3.5 h-3.5 pointer-events-none" />
              ) : (
                <FaKey className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-dim w-3.5 h-3.5 pointer-events-none" />
              )}
              <button
                type="button"
                onClick={() => setShow((v) => !v)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-ink-dim hover:text-ink transition-colors cursor-pointer"
                tabIndex={-1}
                aria-label={show ? "Hide" : "Show"}
              >
                {show ? (
                  <FaEyeSlash className="w-4 h-4" />
                ) : (
                  <FaEye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {error && (
            <div className="p-3 bg-red-100 border-2 border-destructive text-destructive font-mono text-xs shadow-[2px_2px_0px_0px_var(--color-destructive)]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className={`group flex items-center justify-center gap-2 mt-2 px-6 py-3.5 border-2 border-ink font-sans font-bold text-sm uppercase tracking-wider whitespace-nowrap shadow-[4px_4px_0px_0px_var(--color-ink)] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-all duration-150 disabled:opacity-60 cursor-pointer ${
              isVol
                ? "bg-sea-500 hover:bg-sea-700 text-paper"
                : "bg-chrome-400 hover:bg-chrome-600 text-ink"
            }`}
          >
            <span>
              {busy
                ? isVol
                  ? "Signing in…"
                  : "Authenticating…"
                : isVol
                  ? "Sign In to Scanner"
                  : "Unlock Dashboard"}
            </span>
            <FaArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-1" />
          </button>
        </form>
      </div>
    </div>
  );
}
