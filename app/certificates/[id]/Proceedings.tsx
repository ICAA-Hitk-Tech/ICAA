import { FaDownload } from "react-icons/fa6";
import { PROCEEDINGS_BOOK as BOOK } from "@/constants/2027/proceedingsBook";

/** The proceedings download. The page renders it for authors only. */
export default function Proceedings({ id }: { id: string }) {
  return (
    <section className="border-2 border-ink border-l-8 border-l-grove-600 bg-surface shadow-[4px_4px_0px_0px_var(--color-ink)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 sm:gap-6">
      <div className="flex flex-col gap-1 min-w-0">
        <h2 className="font-serif text-xl sm:text-2xl font-bold text-ink leading-snug">
          {BOOK.title}
        </h2>
        <p className="font-sans text-xs sm:text-sm text-ink-dim leading-relaxed">
          {BOOK.text}
        </p>
      </div>
      <a
        href={`/api/certificates/${id}/proceedings/download`}
        className="shrink-0 inline-flex items-center justify-center gap-2 px-5 py-2.5 border-2 border-ink bg-grove-600 text-paper font-bold text-xs uppercase tracking-wider whitespace-nowrap shadow-[2px_2px_0px_0px_var(--color-ink)] hover:bg-grove-800 active:translate-x-px active:translate-y-px active:shadow-none transition-all"
      >
        <FaDownload className="w-3 h-3 shrink-0" />
        {BOOK.button}
      </a>
    </section>
  );
}
