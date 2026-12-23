import { FaDownload } from "react-icons/fa6";
import {
  itemTime,
  type ProgramDay,
  type ProgramItem,
} from "@/constants/2027/program";
import {
  BreakRow,
  EventRow,
  InauguralRow,
  TalkRow,
  TechnicalRow,
} from "./ProgramItems";

const renderItem = (item: ProgramItem) => {
  switch (item.kind) {
    case "break":
      return <BreakRow item={item} />;
    case "event":
      return <EventRow item={item} />;
    case "inaugural":
      return <InauguralRow item={item} />;
    case "talk":
      return <TalkRow item={item} />;
    case "technical":
      return <TechnicalRow item={item} />;
  }
};

const DownloadDay = ({
  day,
  pdf,
  className,
}: {
  day: number;
  pdf: string;
  className: string;
}) => (
  <a
    href={pdf}
    download
    className={`${className} shrink-0 items-center justify-center gap-2 border-2 border-ink bg-surface text-ink px-4 py-3 md:py-2 font-bold text-[13px] shadow-[3px_3px_0px_0px_var(--color-ink)] hover:bg-border active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-abyss-300`}
  >
    <FaDownload className="w-3 h-3" aria-hidden />
    Download Day {day} Schedule
  </a>
);

interface DayScheduleProps {
  day: ProgramDay;
  /** Undefined when the file is missing: no download is shown */
  pdf?: string;
}

const DaySchedule = ({ day, pdf }: DayScheduleProps) => (
  <section aria-labelledby={`day-${day.day}-heading`}>
    <div className="flex items-center justify-between gap-6 pt-7 md:pt-9">
      <h2
        id={`day-${day.day}-heading`}
        className="font-serif text-2xl md:text-3xl text-ink leading-tight"
      >
        {day.weekday}, {day.date}
      </h2>
      {/* Phones have this in the bar at the bottom of the screen */}
      {pdf && (
        <DownloadDay
          day={day.day}
          pdf={pdf}
          className="hidden md:inline-flex"
        />
      )}
    </div>

    <ol className="relative flex flex-col gap-9 md:gap-10 pt-7 before:absolute before:left-[7px] md:before:left-[13.25rem] before:top-7 before:bottom-0 before:-ml-px before:w-0.5 before:bg-ink/25">
      {day.items.map((item) => (
        <li key={itemTime(item).start}>{renderItem(item)}</li>
      ))}
    </ol>

    {pdf && (
      <div className="mt-10 pt-6 border-t-2 border-ink flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <p className="font-serif text-xl md:text-2xl text-ink leading-snug">
          End of Day {day.day}
        </p>
        <DownloadDay day={day.day} pdf={pdf} className="inline-flex" />
      </div>
    )}
  </section>
);

export default DaySchedule;
