"use client";

import { useEffect, useState } from "react";
import { FaArrowRight, FaEye, FaEyeSlash, FaLock } from "react-icons/fa6";
import { MIN_PASSWORD, PASSWORD_HINT, passwordProblem } from "@/lib/password";

const post = async (body: Record<string, string>) => {
  const res = await fetch("/api/invite", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
  return data as { name: string };
};

const inputCls =
  "w-full border-2 border-ink bg-paper px-4 py-3 pl-10 pr-11 font-mono text-sm text-ink placeholder:text-ink-ghost shadow-[2px_2px_0px_0px_var(--color-ink)] focus:outline-none focus:bg-white transition";

/** The token is after "#" in the link, so it is read in the browser only. */
export default function InviteForm({ slug }: { slug: string }) {
  const [token, setToken] = useState("");
  const [name, setName] = useState("");
  const [dead, setDead] = useState("");
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    const t = window.location.hash.slice(1);
    post({ token: t })
      .then((d) => {
        if (cancelled) return;
        setToken(t);
        setName(d.name);
      })
      .catch((e) => {
        if (!cancelled) setDead(e instanceof Error ? e.message : "Please try again.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const problem = passwordProblem(password);
    if (problem) {
      setError(problem);
      return;
    }
    if (password !== repeat) {
      setError("The two passwords don't match.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await post({ token, password });
      // Full navigation (and no way back to the used link)
      window.location.replace(`/${slug}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Please try again.");
      setBusy(false);
    }
  }

  const field = (
    id: string,
    label: string,
    value: string,
    onChange: (v: string) => void,
  ) => (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="font-mono text-xs font-bold text-ink uppercase tracking-wider">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          className={inputCls}
          type={show ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete="new-password"
          minLength={MIN_PASSWORD}
          required
        />
        <FaLock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-dim w-3.5 h-3.5 pointer-events-none" />
        <button
          type="button"
          onClick={() => setShow((v) => !v)}
          className="absolute right-3.5 top-1/2 -translate-y-1/2 text-ink-dim hover:text-ink transition-colors cursor-pointer"
          tabIndex={-1}
          aria-label={show ? "Hide" : "Show"}
        >
          {show ? <FaEyeSlash className="w-4 h-4" /> : <FaEye className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex-1 w-full flex items-center justify-center px-4 sm:px-6 py-8 sm:py-16">
      <div className="w-full max-w-md flex flex-col gap-6 border-2 border-ink bg-surface p-6 sm:p-8 shadow-[4px_4px_0px_0px_var(--color-ink)] sm:shadow-[6px_6px_0px_0px_var(--color-ink)]">
        <div className="border-b-2 border-ink/20 pb-5">
          <h1 className="font-serif text-2xl sm:text-3xl md:text-4xl font-bold text-ink leading-tight">
            {dead ? "Link not valid" : "Set your password"}
          </h1>
          <p className="font-sans text-sm text-ink-dim mt-2 leading-relaxed" aria-live="polite">
            {dead ||
              (name ? (
                <>
                  Your username is <b className="text-ink">{name}</b>. Remember
                  it: you need both to sign in again.
                </>
              ) : (
                "Checking your link…"
              ))}
          </p>
        </div>

        {name && !dead && (
          <form onSubmit={submit} className="flex flex-col gap-5">
            <input type="text" name="username" autoComplete="username" value={name} readOnly hidden />
            <div className="flex flex-col gap-2">
              {field("new-password", "New password", password, setPassword)}
              <p className="font-sans text-xs text-ink-dim leading-relaxed">{PASSWORD_HINT}</p>
            </div>
            {field("repeat-password", "Repeat password", repeat, setRepeat)}

            {error && (
              <div
                role="alert"
                className="p-3 bg-red-100 border-2 border-destructive text-destructive font-mono text-xs shadow-[2px_2px_0px_0px_var(--color-destructive)]"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="group flex items-center justify-center gap-2 mt-2 px-6 py-3.5 border-2 border-ink font-sans font-bold text-sm uppercase tracking-wider whitespace-nowrap shadow-[4px_4px_0px_0px_var(--color-ink)] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-all duration-150 disabled:opacity-60 cursor-pointer bg-sea-500 hover:bg-sea-700 text-paper"
            >
              <span>{busy ? "Saving…" : "Save and open scanner"}</span>
              <FaArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-1" />
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
