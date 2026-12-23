import type { Metadata } from "next";
import { FaCalendarDays, FaLocationDot } from "react-icons/fa6";
import BackButton from "@/components/2027/BackButton";
import DaySchedule from "@/components/2027/program/DaySchedule";
import DayTabs from "@/components/2027/program/DayTabs";
import {
  FULL_SCHEDULE_PDF,
  PROGRAM,
  PROGRAM_DATES,
  PROGRAM_VENUE,
  daySchedulePdf,
} from "@/constants/2027/program";
import { publicFile } from "@/lib/publicFile";

export const metadata: Metadata = {
  title: "Program Schedule",
  description:
    "Full conference schedule for ICAA 2027: session timings, keynote and plenary talks, paper presentations, and special events, 6 to 8 January 2027.",
};

const ProgramPage = () => {
  // A download button is shown only if its PDF is in public/
  const days = PROGRAM.map((day) => {
    const pdf = publicFile(daySchedulePdf(day.day));
    return {
      day: day.day,
      weekday: day.weekday,
      date: day.date,
      short: day.date.replace(/^(\w{3})\w* 0?(\d+),.*$/, "$2 $1"),
      pdf,
      content: <DaySchedule day={day} pdf={pdf} />,
    };
  });

  return (
    <div className="bg-paper text-ink pt-24 md:pb-20">
      <div className="px-4 md:px-6 max-w-5xl mx-auto flex flex-col gap-5 pb-4">
        <div className="flex justify-between items-center border-b-2 border-ink pb-4">
          <h1 className="text-4xl md:text-5xl lg:text-6xl font-serif font-black text-ink">
            Program Schedule
          </h1>
          <BackButton />
        </div>
        <div className="flex flex-col md:flex-row md:gap-10 gap-2 font-mono text-sm text-ink">
          <p className="flex items-start gap-3">
            <FaCalendarDays className="w-4 h-4 mt-0.5 shrink-0 text-grove-600" aria-hidden />
            <span className="font-bold">{PROGRAM_DATES}</span>
          </p>
          <p className="flex items-start gap-3">
            <FaLocationDot className="w-4 h-4 mt-0.5 shrink-0 text-grove-600" aria-hidden />
            {PROGRAM_VENUE}
          </p>
        </div>
      </div>

      <DayTabs days={days} fullPdf={publicFile(FULL_SCHEDULE_PDF)} />
    </div>
  );
};

export default ProgramPage;
