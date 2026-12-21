import { FaMicrophoneLines, FaHeart } from "react-icons/fa6";

/** Shown when a keynote speaker (KNS) scans their QR. */
export default function ThankYou({ name }: { name: string }) {
  return (
    <section className="relative border-2 border-ink bg-surface shadow-[6px_6px_0px_0px_var(--color-ink)] overflow-hidden">
      {/* Kicker bar */}
      <div className="flex items-center justify-between gap-3 border-b-2 border-ink bg-ink px-4 py-2.5 sm:px-6">
        <span className="flex items-center gap-2 text-chrome-400 font-mono font-bold text-[10px] sm:text-xs uppercase tracking-widest">
          <FaMicrophoneLines className="w-3.5 h-3.5 shrink-0" />
          Keynote Speaker
        </span>
        <span className="text-paper/70 font-mono font-bold text-[10px] sm:text-xs uppercase tracking-widest">
          ICAA 2027
        </span>
      </div>

      <div className="relative px-5 py-8 sm:px-10 sm:py-12 flex flex-col gap-5 sm:gap-6">
        {/* Sticker, as on the site */}
        <span
          aria-hidden
          className="absolute right-4 top-4 sm:right-8 sm:top-6 rotate-6 border-2 border-ink bg-chrome-400 px-2.5 py-1 font-mono font-black text-[10px] sm:text-xs uppercase tracking-wider text-ink shadow-[3px_3px_0px_0px_var(--color-ink)]"
        >
          Thank you!!
        </span>

        <p className="font-mono text-xs sm:text-sm uppercase tracking-widest text-ink-dim font-bold pr-28">
          With gratitude,
        </p>

        <h1 className="font-serif text-4xl sm:text-5xl lg:text-6xl text-ink leading-[1.05] wrap-break-word">
          Thank you,
          <br />
          <span className="text-grove-600">{name}</span>
        </h1>

        <p className="font-sans text-sm sm:text-base text-ink leading-relaxed max-w-2xl">
          for your keynote address at the International Conference on{" "}
          <span className="text-abyss-500 font-bold">Applied</span>{" "}
          <span className="text-grove-600 font-bold">Algorithms</span>. Your
          insights and your valuable contribution helped make ICAA 2027 a
          success, and we are truly honoured to have had you with us.
        </p>

        <div className="flex flex-wrap gap-2 sm:gap-3 pt-1">
          <span className="border-2 border-ink bg-paper px-3 py-1.5 font-mono font-bold text-[10px] sm:text-xs uppercase tracking-wider text-ink">
            06 – 08 January 2027
          </span>
          <span className="border-2 border-ink bg-paper px-3 py-1.5 font-mono font-bold text-[10px] sm:text-xs uppercase tracking-wider text-ink">
            Heritage Institute of Technology, Kolkata
          </span>
        </div>

        <p className="flex items-center gap-2 border-t-2 border-dashed border-ink/20 pt-4 font-serif italic text-base sm:text-lg text-ink">
          <FaHeart className="w-4 h-4 shrink-0 text-chrome-600" />
          The ICAA 2027 Organising Committee
        </p>
      </div>
    </section>
  );
}
