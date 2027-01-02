import { FaDownload } from "react-icons/fa6";
import { Proceeding } from "@/lib/types";

/** This year's volume, above the book so it is seen without opening it. */
export default function LatestVolume({
  volume,
  downloadReady,
}: {
  volume: Proceeding;
  downloadReady: boolean;
}) {
  return (
    <section className="flex flex-col md:flex-row md:items-end justify-between gap-5 md:gap-12">
      <div className="min-w-0">
        <p className="font-mono text-[11px] md:text-xs uppercase tracking-widest font-bold text-grove-600">
          Springer Verlag · LNCS {volume.volume}
        </p>
        <h2 className="mt-1.5 font-serif text-[1.7rem] md:text-4xl font-black text-ink leading-tight">
          {volume.title}
        </h2>
        <p className="mt-2 text-[13px] md:text-sm text-ink-dim leading-relaxed text-justify md:text-left">
          {volume.description}
        </p>
        <p className="mt-1.5 text-[13px] md:text-sm text-ink leading-relaxed">
          <span className="text-ink-dim">Editors:</span>{" "}
          {volume.editors.replace(" (Eds.)", "")}
        </p>
      </div>

      {volume.download && downloadReady && (
        <a
          href={volume.download}
          className="shrink-0 inline-flex items-center justify-center gap-2.5 px-5 py-3 bg-grove-600 hover:bg-grove-800 text-paper font-bold text-sm whitespace-nowrap transition-colors duration-150"
        >
          <FaDownload className="w-3.5 h-3.5" />
          Download Proceedings
        </a>
      )}
    </section>
  );
}
