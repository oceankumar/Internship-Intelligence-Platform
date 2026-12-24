"use client";
import { hoursAgo, number } from "../lib/format";
import { useApi } from "../lib/hooks";
import type { Status } from "../lib/types";
import { Notice, Page } from "./ui";

const WEIGHTS: [string, number, string][] = [
  ["Skills", 34, "What the posting asks for, weighted by how rare each skill is. Skills you’ve used count more than ones you list, and close relatives earn part credit."],
  ["Role", 28, "Titles map to 52 role families with known distances, so a full-stack search also finds backend work."],
  ["Similar work", 16, "Embeddings compare each project and job on your résumé with the posting."],
  ["Level", 13, "Seniority and years asked for, against where you are now."],
  ["Location", 9, "Your countries and cities, and whether a remote role hires where you live."],
];
const H = ({ children }: { children: React.ReactNode }) => <h2 className="text-[23px] font-bold tracking-[-0.02em]">{children}</h2>;

export function HowItWorks() {
  const { data, error } = useApi<Status>("status");
  return (
    <Page title="How it works" lead="No database, no paid services, and no language model deciding your score.">
      <div className="grid gap-16 text-[16px]">
        <section><H>The pipeline</H><ol className="mt-4 grid gap-4 text-ink-2">{[
          ["Collect.", `Every six hours, ${data ? number(data.boards) : "over a thousand"} company boards and ${data?.feeds ?? 8} public feeds are read. New boards are found by following links in community trackers.`],
          ["Understand.", "Skills, years, pay, visa policy and location are read out of each posting. Anything unstated stays blank."],
          ["Index.", "Duplicates are merged and everything is packed into one compact file: int8 embeddings, a BM25 index and metadata."],
          ["Match.", "Your résumé is scored against every role in that file, while a live search looks for anything newer."],
        ].map(([title, text]) => <li key={title}><b className="font-semibold text-ink">{title}</b> {text}</li>)}</ol></section>
        <section><H>The score</H><dl className="mt-3 divide-y divide-line">{WEIGHTS.map(([name, points, text]) => <div key={name} className="grid gap-x-6 py-3.5 sm:grid-cols-[9.5rem_1fr]"><dt className="font-semibold">{name} <span className="font-normal tabular-nums text-ink-3">{points}</span></dt><dd className="text-ink-2">{text}</dd></div>)}</dl>
          <p className="mt-4 text-ink-2">Hard facts cap the total: too many years asked for, no visa sponsorship when you need it, or a different graduation year. The reason is always shown.</p></section>
        <section><H>The sources</H>{error ? <div className="mt-4"><Notice tone="bad">{error}</Notice></div> : !data ? <div className="skeleton mt-4 h-64" /> : <>
          <p className="mt-2 text-ink-2">{data.raw > 0 && `${number(data.raw)} postings read, ${number(data.jobs)} kept. `}Updated {hoursAgo(data.built_at)}.</p>
          <table className="mt-4 w-full text-left"><thead className="text-[14px] text-ink-3"><tr><th className="py-2 font-normal">Source</th><th className="py-2 text-right font-normal">Boards</th><th className="py-2 text-right font-normal">Listed</th></tr></thead><tbody className="divide-y divide-line border-t border-line tabular-nums">{data.sources.map((s) => <tr key={s.id}><th className="py-2.5 font-medium">{s.name}</th><td className="text-right text-ink-2">{s.boards ?? "Feed"}</td><td className="text-right">{s.failed && !s.seen ? <span className="text-miss">Unavailable</span> : number(s.listed)}</td></tr>)}</tbody></table></>}</section>
        <section><H>Your data</H><p className="mt-3 text-ink-2">Your file is read in memory, sent back to your browser, and not stored or logged. Matching uses your skills and work descriptions, never your name, email or phone. Live search sends only the title, type and country you chose. AI writing help, where it&rsquo;s switched on, sends your work history to the provider named beside the button, only when you press it.</p></section>
        <section><H>The limits</H><p className="mt-3 text-ink-2">Only employers with public boards are covered, and they lean towards technology companies and the United States. LinkedIn, Internshala and Workday have no open feed, so they&rsquo;re linked, not copied. A score is about fit on paper. It doesn&rsquo;t predict whether you&rsquo;ll be hired.</p></section>
      </div>
    </Page>
  );
}
