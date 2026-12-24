import Image from "next/image";
import type { ReactNode } from "react";
import { FaChevronDown, FaMugHot, FaUtensils } from "react-icons/fa6";
import { KEYNOTE_SPEAKERS } from "@/constants/2027/keynoteSpeakers";
import {
  INAUGURAL_SESSION,
  itemTime,
  type Paper,
  type ProgramItem,
} from "@/constants/2027/program";

type Item<K extends ProgramItem["kind"]> = Extract<ProgramItem, { kind: K }>;

/** "09:45 – 10:45 AM", or both halves when it crosses noon. */
const timeRange = (start: string, end: string) =>
  start.slice(-2) === end.slice(-2)
    ? `${start.slice(0, -3)} – ${end}`
    : `${start} – ${end}`;

/** Marks on the timeline: a coloured diamond, or a round icon for breaks. */
const Diamond = ({ color = "bg-chrome-400" }: { color?: string }) => (
  <span
    className={`block w-3.5 h-3.5 rotate-45 border border-ink shadow-[1px_1px_0px_0px_var(--color-ink)] ${color}`}
  />
);

/**
 * One line of the day. Wide screens: time left of the timeline, content right.
 * Phones: the timeline runs down the left edge with the time above the content.
 */
const Row = ({
  time,
  aside,
  node,
  children,
  className = "",
}: {
  time: string;
  aside?: ReactNode;
  node?: ReactNode;
  children: ReactNode;
  className?: string;
}) => (
  <div
    className={`relative pl-8 md:pl-0 grid grid-cols-1 md:grid-cols-[11.5rem_1fr] gap-x-14 gap-y-1.5 ${className}`}
  >
    {node && (
      <span
        aria-hidden
        className="absolute left-[7px] md:left-[13.25rem] top-0 h-6 md:h-7 -translate-x-1/2 flex items-center"
      >
        {node}
      </span>
    )}
    <div className="flex flex-wrap md:flex-nowrap md:flex-col items-baseline gap-x-3 gap-y-1 font-mono tabular-nums md:pt-0.5">
      <p
        className={`whitespace-nowrap ${node ? "text-sm font-bold text-ink leading-6" : "text-[13px] text-ink-dim"}`}
      >
        {time}
      </p>
      {aside}
    </div>
    <div className="min-w-0">{children}</div>
  </div>
);

const Title = ({ children }: { children: ReactNode }) => (
  <h3 className="font-serif text-xl md:text-2xl text-ink leading-snug md:-mt-0.5">
    {children}
  </h3>
);

export const BreakRow = ({ item }: { item: Item<"break"> }) => {
  const Icon = item.title === "Lunch" ? FaUtensils : FaMugHot;
  return (
    <Row
      time={timeRange(item.start, item.end)}
      node={
        <span className="flex items-center justify-center w-7 h-7 rounded-full bg-chrome-200 text-ink border-4 border-paper box-content">
          <Icon className="w-3 h-3" />
        </span>
      }
    >
      <h3 className="font-mono text-sm text-ink md:leading-7">{item.title}</h3>
    </Row>
  );
};

export const EventRow = ({ item }: { item: Item<"event"> }) => (
  <Row node={<Diamond />} time={timeRange(item.start, item.end)}>
    <Title>{item.title}</Title>
  </Row>
);

/** Inauguration Ceremony: becomes expandable once INAUGURAL_SESSION is filled. */
export const InauguralRow = ({ item }: { item: Item<"inaugural"> }) => {
  const time = timeRange(item.start, item.end);

  if (INAUGURAL_SESSION.length === 0) {
    return (
      <Row node={<Diamond />} time={time}>
        <Title>{item.title}</Title>
        {/* <p className="font-mono text-[13px] text-ink-dim mt-1">
          Detailed programme to be announced soon.
        </p> */}
      </Row>
    );
  }

  return (
    <details className="group">
      <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-abyss-300">
        <Row node={<Diamond />} time={time}>
          <Title>{item.title}</Title>
          <span className="inline-flex items-center gap-2 mt-1.5 font-mono text-[13px] font-bold text-sea-700 underline underline-offset-4">
            <span className="group-open:hidden">View details</span>
            <span className="hidden group-open:inline">Hide details</span>
            <FaChevronDown
              className="w-2.5 h-2.5 transition-transform duration-200 group-open:rotate-180"
              aria-hidden
            />
          </span>
        </Row>
      </summary>
      <ol className="mt-4">
        {INAUGURAL_SESSION.map((step) => (
          <li key={`${step.start}-${step.title}`}>
            <Row time={timeRange(step.start, step.end)} className="py-3">
              <h4 className="font-serif text-[17px] text-ink leading-snug">
                {step.title}
              </h4>
              {step.person && (
                <p className="font-mono text-[13px] font-bold text-ink mt-0.5">
                  {step.person}
                </p>
              )}
              {step.roles?.map((role) => (
                <p
                  key={role}
                  className="font-mono text-[13px] text-ink-dim leading-relaxed"
                >
                  {role}
                </p>
              ))}
            </Row>
          </li>
        ))}
      </ol>
    </details>
  );
};

/** Invited talks: laid out like a session, lifted by a soft tint and a photo. */
export const TalkRow = ({ item }: { item: Item<"talk"> }) => {
  const photo = KEYNOTE_SPEAKERS.find((s) => item.speaker.endsWith(s.name))?.image;
  return (
    <Row
      node={<Diamond color="bg-abyss-700" />}
      time={timeRange(item.start, item.end)}
      aside={
        <p className="text-[13px] font-bold text-abyss-700 whitespace-nowrap">
          {item.type}
          {item.mode && <span className="text-abyss-300"> ({item.mode})</span>}
        </p>
      }
    >
      <article className="bg-surface px-3.5 py-4 md:p-5 mt-1 md:-mt-4">
        <Title>{item.title}</Title>
        <div className="flex items-center gap-3.5 mt-3">
          {photo && (
            <Image
              src={photo}
              alt={item.speaker}
              width={128}
              height={128}
              className="w-14 h-14 shrink-0 rounded-full border-2 border-ink object-cover bg-white"
            />
          )}
          <p className="min-w-0 font-mono text-sm text-ink leading-relaxed">
            <span className="font-bold">{item.speaker}</span>
            <span className="block text-[13px] text-ink-dim">
              {item.affiliation}
            </span>
          </p>
        </div>
        <p className="font-mono text-[13px] text-ink-dim leading-relaxed mt-3">
          Session Chair: {item.chair}
        </p>
      </article>
    </Row>
  );
};

/** One paper: phones get a slim time column so titles line up and scan easily. */
const PaperRow = ({ paper }: { paper: Paper }) => (
  <div className="relative pl-8 md:pl-0 grid grid-cols-[2.75rem_1fr] md:grid-cols-[11.5rem_1fr] gap-x-3 md:gap-x-14 py-3.5 before:absolute before:top-0 before:right-0 before:left-8 md:before:left-[15rem] before:h-px before:bg-ink/15">
    <div className="font-mono text-[13px] text-ink-dim tabular-nums md:pt-0.5">
      <p className="md:hidden leading-5 pt-0.5">
        <span className="block font-bold text-ink">
          {paper.start.slice(0, 5)}
        </span>
        <span className="sr-only">to </span>
        {paper.end.slice(0, 5)}
      </p>
      <p className="hidden md:block whitespace-nowrap">
        {timeRange(paper.start, paper.end)}
      </p>
      <p className="hidden md:block text-xs mt-1">PID {paper.pid}</p>
    </div>
    <div className="min-w-0">
      <h4 className="font-serif text-[17px] sm:text-lg text-ink leading-snug wrap-break-word text-pretty">
        {paper.title}
      </h4>
      <p className="font-mono text-[13px] text-ink-dim leading-relaxed mt-1">
        <span className="md:hidden font-bold">PID {paper.pid}: </span>
        {paper.authors}
      </p>
    </div>
  </div>
);

export const TechnicalRow = ({ item }: { item: Item<"technical"> }) => {
  const { start, end } = itemTime(item);
  const online = item.mode === "Online";
  return (
    <article>
      <Row
        node={<Diamond color={online ? "bg-abyss-300" : "bg-grove-400"} />}
        time={timeRange(start, end)}
        aside={
          <p
            className={`text-[13px] font-bold ${online ? "text-abyss-300" : "text-grove-600"}`}
          >
            {item.mode}
          </p>
        }
      >
        <Title>Technical Session {item.number}</Title>
        <p className="font-mono text-[13px] text-ink-dim leading-relaxed mt-1">
          Session Chair: {item.chair}
        </p>
      </Row>
      <ol className="mt-4">
        {item.papers.map((paper) => (
          <li key={paper.pid}>
            <PaperRow paper={paper} />
          </li>
        ))}
      </ol>
    </article>
  );
};
