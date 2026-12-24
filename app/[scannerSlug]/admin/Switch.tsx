/** On/off switch used across the admin panel. */
export default function Switch({
  on,
  busy,
  onClick,
  label,
}: {
  on: boolean;
  busy: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={busy}
      className="inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
    >
      <span
        className={`text-[10px] font-bold uppercase tracking-wider w-6 text-right ${
          on ? "text-sea-700" : "text-red-700"
        }`}
      >
        {on ? "On" : "Off"}
      </span>
      <span
        className={`relative inline-block w-10 h-6 rounded-full border-2 border-ink transition-colors ${
          on ? "bg-sea-500" : "bg-paper"
        }`}
      >
        <span
          className={`absolute top-0.5 w-4 h-4 rounded-full border-2 border-ink transition-all ${
            on ? "left-[18px] bg-paper" : "left-0.5 bg-ink/30"
          }`}
        />
      </span>
    </button>
  );
}
