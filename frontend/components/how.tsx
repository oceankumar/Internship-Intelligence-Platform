"use client";
import { ArrowUpRight } from "lucide-react";
import { hoursAgo, number } from "../lib/format";
import { useApi } from "../lib/hooks";
import type { Status } from "../lib/types";
import { Notice, Page } from "./ui";

const REPO = "https://github.com/oceankumar/Internship-Intelligence-Platform";
const WEIGHTS: [string, number, string][] = [
  ["Skills", 34, "Each stated requirement is weighted by how rare it is and how early it appears. Skills you have used count more than ones you only list, and close relatives earn part credit: knowing Flask goes some way towards FastAPI."],
  ["Role", 28, "Titles map to 52 role families with known distances between them, so a full-stack search also surfaces backend work, ranked a little lower."],
  ["Similar work", 16, "Sentence embeddings compare each project and job on your résumé with the posting. The closest one becomes your “lead with”."],
  ["Level", 13, "Seniority and years asked for, set against where you are now."],
  ["Location", 9, "Your countries and cities, and whether a remote role hires where you live."],
];

export function HowItWorks() {
  const { data, error } = useApi<Status>("status");
  return (
    <Page narrow title="How it works" lead="A crawler, a search index, a matching engine and a browser-only store for your data. Everything runs on free tiers, without a database." actions={<a className="btn btn-line" href={REPO} target="_blank" rel="noopener">Source code<ArrowUpRight size={16} /></a>}>
      <div className="grid gap-14">
        <section><h2 className="text-[23px] font-bold">From job boards to your screen</h2>
          <ol className="mt-5 grid gap-6">{[
            ["Collect", `A scheduled job reads ${data ? number(data.boards) : "over a thousand"} company boards on Greenhouse, Lever, Ashby and SmartRecruiters, plus ${data?.feeds ?? 8} public feeds. It also finds new boards by following the links in community trackers.`],
            ["Understand", "Each posting is split into requirements, nice-to-haves and company boilerplate. Skills, years, pay, visa policy, graduation year and location are read out. Anything unstated stays blank."],
            ["Index", "Duplicates are merged, then the lot is packed into one compact file: int8 embeddings, a BM25 index and metadata. It’s published as a GitHub release, and the API loads it into memory."],
            ["Match", "Your résumé is parsed in memory and scored against every role in the index. A live search then checks the web for anything posted since."],
          ].map(([title, text], i) => <li key={title} className="grid grid-cols-[2.2rem_1fr]"><span className="text-[19px] font-bold tabular-nums text-ink-3">{i + 1}</span><div><h3 className="text-[17px] font-bold">{title}</h3><p className="mt-0.5 max-w-[64ch] text-ink-2">{text}</p></div></li>)}</ol>
        </section>
        <section><h2 className="text-[23px] font-bold">What makes up a score</h2><p className="mt-1 text-ink-2">A fixed formula, so the same résumé and posting always get the same number. No language model sets it.</p>
          <dl className="mt-5 divide-y divide-line border-y border-line">{WEIGHTS.map(([name, points, text]) => <div key={name} className="grid gap-x-6 gap-y-1 py-4 sm:grid-cols-[9rem_1fr]"><dt className="font-bold">{name}<span className="ml-2 font-medium tabular-nums text-ink-3">{points} points</span></dt><dd className="text-ink-2">{text}</dd></div>)}</dl>
          <p className="mt-4 max-w-[66ch] text-ink-2">Hard facts cap the total. Asking for three more years than you have, refusing sponsorship you need, or requiring a different graduation year holds a role down however well the rest fits. The reason is always shown.</p>
        </section>
        <section><h2 className="text-[23px] font-bold">Where the roles come from</h2>
          {error ? <div className="mt-4"><Notice tone="bad">{error}</Notice></div> : !data ? <div className="skeleton mt-4 h-64" /> : (
            <><p className="mt-1 text-ink-2">Last crawl {hoursAgo(data.built_at)}{data.raw > 0 && `: ${number(data.raw)} postings read in ${data.crawl_seconds} seconds, ${number(data.jobs)} kept after filtering and merging`}.</p>
              <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[460px] text-left text-[15px]"><thead className="border-b border-line-2 text-[14px] text-ink-3"><tr><th className="py-2 font-medium">Source</th><th className="py-2 text-right font-medium">Boards read</th><th className="py-2 text-right font-medium">Postings read</th><th className="py-2 text-right font-medium">Listed here</th></tr></thead>
                <tbody className="divide-y divide-line tabular-nums">{data.sources.map((s) => <tr key={s.id}><th className="py-2.5 font-medium">{s.name}</th><td className="text-right text-ink-2">{s.boards ?? "Feed"}</td><td className="text-right text-ink-2">{number(s.seen)}</td><td className="text-right">{s.failed && !s.seen ? <span className="text-miss">Unavailable</span> : number(s.listed)}</td></tr>)}</tbody></table></div></>
          )}
        </section>
        <section><h2 className="text-[23px] font-bold">Your data</h2><p className="mt-2 max-w-[66ch] text-ink-2">Your file is read in memory to build a profile, sent back to your browser, and not stored or logged. Matching uses your skills and work descriptions, never your name, email or phone number. Live search sends only the job title, type and country you chose. AI writing help, where it’s switched on, sends your work history to the provider named beside the button, and only when you press it.</p></section>
        <section><h2 className="text-[23px] font-bold">Known limits</h2><ul className="mt-3 grid max-w-[66ch] list-disc gap-2 pl-5 text-ink-2"><li>Only employers with public boards are covered. LinkedIn, Internshala and Workday don’t offer open feeds, so they’re linked rather than copied.</li><li>Coverage leans towards technology companies and the United States.</li><li>Skills are read from about 1,300 known phrasings. An unusual one can be missed, and you can add it yourself.</li><li>A score is about fit on paper. It doesn’t predict whether you’ll be hired.</li></ul></section>
      </div>
    </Page>
  );
}
