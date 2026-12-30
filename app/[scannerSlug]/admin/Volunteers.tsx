"use client";

import { useState } from "react";
import { FaCheck, FaCopy, FaShareNodes } from "react-icons/fa6";
import type { AdminStatsData, VolunteerStatus } from "@/lib/types";
import { useConfirm, type ConfirmOptions } from "./Confirm";
import ScrollArea from "./ScrollArea";
import { useToast } from "./Toasts";

type Volunteer = AdminStatsData["volunteers"][number];
type Action = "invite" | "reset" | "sign-out" | "disable" | "enable";

const STATUS: Record<VolunteerStatus, { label: string; cls: string }> = {
  active: { label: "Active", cls: "text-sea-700" },
  invited: { label: "Invite sent", cls: "text-ink/60" },
  expired: { label: "Link expired", cls: "text-red-700" },
  disabled: { label: "Disabled", cls: "text-red-700" },
};

const buttonCls =
  "inline-flex items-center justify-center gap-2 border-2 border-ink font-mono font-bold text-xs uppercase tracking-wider whitespace-nowrap shadow-[3px_3px_0px_0px_var(--color-ink)] hover:translate-x-px hover:translate-y-px hover:shadow-none transition-all disabled:opacity-50 cursor-pointer";

/** Invite volunteers by link, and cut off access when a phone is lost. */
export default function Volunteers({
  slug,
  volunteers,
  onChanged,
}: {
  slug: string;
  volunteers: Volunteer[];
  onChanged: () => Promise<void>;
}) {
  const toast = useToast();
  const confirm = useConfirm();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [link, setLink] = useState<{ name: string; url: string } | null>(null);
  const [copied, setCopied] = useState(false);

  async function run(action: Action, who: string, done: string, detail: string) {
    setBusy(who);
    try {
      const res = await fetch("/api/admin/volunteers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, name: who }),
      });
      if (res.status === 401) {
        window.location.assign(`/${slug}/login?as=admin`);
        return false;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Please try again.");

      if (data.invite) {
        // After "#", so the token never reaches server logs
        setLink({
          name: data.volunteer,
          url: `${window.location.origin}/${slug}/invite#${data.invite}`,
        });
        setCopied(false);
      } else if (link?.name === who && action === "disable") {
        setLink(null);
      }
      toast.success(done, detail);
      await onChanged();
      return true;
    } catch (e) {
      toast.error("That didn't work", e instanceof Error ? e.message : "Please try again.");
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function ask(
    options: ConfirmOptions,
    ...args: Parameters<typeof run>
  ) {
    if (await confirm(options)) await run(...args);
  }

  async function invite(e: React.FormEvent) {
    e.preventDefault();
    if (await run("invite", name, "Volunteer added", "Now send them the invite link."))
      setName("");
  }

  async function copy() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link.url);
      setCopied(true);
    } catch {
      toast.error("Couldn't copy", "Select the link and copy it yourself.");
    }
  }

  const rowActions = (v: Volunteer) => {
    const reset = {
      label: v.status === "active" ? "Reset" : "New link",
      onClick: () =>
        ask(
          {
            title: `New invite link for @${v.name}?`,
            message:
              v.status === "active"
                ? "They are signed out now, and their old password stops working."
                : "Any link you sent before stops working.",
            confirmLabel: "Create link",
          },
          "reset",
          v.name,
          "New link ready",
          `Send it to @${v.name}.`,
        ),
    };
    if (v.status === "disabled")
      return [
        {
          label: "Enable",
          onClick: () =>
            run("enable", v.name, "Volunteer enabled", `@${v.name} can sign in again.`),
        },
      ];
    return [
      ...(v.status === "active"
        ? [
            {
              label: "Sign out",
              onClick: () =>
                ask(
                  {
                    title: `Sign @${v.name} out everywhere?`,
                    message: "They can sign in again with the same password.",
                    confirmLabel: "Sign out",
                  },
                  "sign-out",
                  v.name,
                  "Signed out",
                  `@${v.name} is signed out on every phone.`,
                ),
            },
          ]
        : []),
      reset,
      {
        label: "Disable",
        onClick: () =>
          ask(
            {
              title: `Disable @${v.name}?`,
              message:
                "They are signed out now and cannot sign in until you enable them. Meals they recorded stay.",
              confirmLabel: "Disable",
              tone: "danger",
            },
            "disable",
            v.name,
            "Volunteer disabled",
            `@${v.name} can no longer use the scanner.`,
          ),
      },
    ];
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
      <div className="space-y-5 min-w-0">
        <div>
          <h3 className="font-serif text-xl font-bold text-ink">Invite Volunteer</h3>
          <p className="font-mono text-xs text-ink/70 mt-1">
            They choose their own password from a link that works once and
            expires in 24 hours.
          </p>
        </div>

        <form onSubmit={invite} className="space-y-4">
          <div>
            <label
              htmlFor="volunteer-name"
              className="block font-mono text-xs uppercase font-bold text-ink mb-1"
            >
              Volunteer Name
            </label>
            <input
              id="volunteer-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. rahul"
              autoCapitalize="none"
              autoCorrect="off"
              autoComplete="off"
              required
              minLength={2}
              maxLength={40}
              className="w-full px-3 py-2 bg-paper border-2 border-ink font-mono text-xs focus:outline-none focus:ring-2 focus:ring-sea-500"
            />
          </div>
          <button
            type="submit"
            disabled={busy !== null}
            className={`${buttonCls} w-full py-2.5 bg-grove-600 text-paper`}
          >
            Create invite link
          </button>
        </form>

        {link && (
          <div className="border-t-2 border-ink pt-4 space-y-3" aria-live="polite">
            <p className="font-mono text-xs text-ink">
              Link for <b>@{link.name}</b>. Send it only to them: it is shown
              here once.
            </p>
            <input
              readOnly
              value={link.url}
              onFocus={(e) => e.target.select()}
              aria-label={`Invite link for ${link.name}`}
              className="w-full bg-transparent border-b-2 border-ink/30 py-1.5 font-mono text-xs text-ink/80 focus:outline-none focus:border-ink"
            />
            <div className="flex flex-wrap gap-3">
              <button type="button" onClick={copy} className={`${buttonCls} h-10 px-4 bg-ink text-paper`}>
                {copied ? <FaCheck className="w-3 h-3" /> : <FaCopy className="w-3 h-3" />}
                {copied ? "Copied" : "Copy link"}
              </button>
              {"share" in navigator && (
                <button
                  type="button"
                  onClick={() =>
                    navigator
                      .share({
                        title: "ICAA scanner invite",
                        text: `Your ICAA scanner login (username: ${link.name}). Open this link to set your password:`,
                        url: link.url,
                      })
                      .catch(() => {})
                  }
                  className={`${buttonCls} h-10 px-4 bg-paper text-ink`}
                >
                  <FaShareNodes className="w-3 h-3" />
                  Share
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="min-w-0">
        <h4 className="font-mono text-xs font-bold uppercase text-ink/80 mb-3">
          Volunteers ({volunteers.length})
        </h4>
        <ScrollArea
          size="sm"
          footer={
            <>
              <b className="text-ink">
                {volunteers.filter((v) => v.status === "active").length}
              </b>{" "}
              active
            </>
          }
        >
          {volunteers.length === 0 ? (
            <p className="p-6 text-center font-mono text-xs text-ink/60 italic">
              No volunteers yet.
            </p>
          ) : (
            <ul className="divide-y divide-ink/20">
              {volunteers.map((v) => (
                <li
                  key={v._id}
                  className={`px-3 py-2.5 font-mono text-xs transition-opacity ${busy === v.name ? "opacity-50" : ""}`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-bold text-ink truncate">@{v.name}</span>
                    <span
                      className={`shrink-0 text-[10px] font-bold uppercase tracking-wider ${STATUS[v.status].cls}`}
                    >
                      {STATUS[v.status].label}
                    </span>
                  </div>
                  <div className="flex items-center gap-5 mt-1">
                    {rowActions(v).map((a) => (
                      <button
                        key={a.label}
                        type="button"
                        onClick={a.onClick}
                        disabled={busy !== null}
                        aria-label={`${a.label} ${v.name}`}
                        className="py-1 underline underline-offset-4 text-ink/60 hover:text-ink cursor-pointer disabled:cursor-not-allowed"
                      >
                        {a.label}
                      </button>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </ScrollArea>
      </div>
    </div>
  );
}
