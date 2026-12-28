"use client";
import { ArrowUpRight, ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ApiError, mySkills, post } from "../lib/api";
import { ago, day, LEVELS, MEANING, MODES, place, SOURCES, STAGES, TYPES } from "../lib/format";
import { useSaved } from "../lib/store";
import type { Detail, Job, Mark, Match, Parts, Stage } from "../lib/types";
import { KitPanel } from "./kit";
import { Meter, Notice, Score } from "./ui";

const PARTS: [keyof Parts, string, number][] = [["skills", "Skills", 34], ["role", "Role", 28], ["semantic", "Similar work", 16], ["level", "Level", 13], ["location", "Location", 9]];

export function JobRow({ job, active, onOpen, isNew }: { job: Match; active: boolean; onOpen: () => void; isNew: boolean }) {
  const stage = useSaved((s) => s.tracked[job.id]?.stage);
  const tag = stage ? STAGES[stage] : job.live ? "Live" : isNew ? "New" : "";
  return (
    <button type="button" onClick={onOpen} aria-current={active || undefined} data-job={job.id} className="grid w-full grid-cols-[3.4rem_1fr] gap-x-3 rounded-xl px-3 py-3.5 text-left transition-colors hover:bg-sunk lg:aria-[current]:bg-sunk">
      <Score value={job.score} verdict={job.verdict} />
      <span className="min-w-0">
        <span className="block font-semibold leading-snug">{job.title}</span>
        <span className="mt-0.5 block truncate text-[14.5px] text-ink-2">{job.company}, {place(job)}</span>
        {(tag || job.pay_label) && <span className="mt-0.5 block truncate text-[13.5px] text-ink-3">{[tag, job.pay_label].filter(Boolean).join(", ")}</span>}
      </span>
    </button>
  );
}

const NOTE = { have: "on your resume", near: "you have something close", missing: "not on your resume" };

function run(text: string, from: number, marks: Mark[]): React.ReactNode[] {
  const out: React.ReactNode[] = [], to = from + text.length;
  let cursor = from;
  for (const m of marks) {
    if (m.start < cursor || m.end > to) continue;
    out.push(text.slice(cursor - from, m.start - from), <mark key={m.start} className={`hl ${m.kind === "near" ? "hl-near" : m.kind === "missing" ? "hl-miss" : ""}`} title={`${m.skill}: ${NOTE[m.kind]}`}>{text.slice(m.start - from, m.end - from)}</mark>);
    cursor = m.end;
  }
  return [...out, text.slice(cursor - from)];
}

/** The posting's own text, with its lists and headings restored and skills highlighted. */
export function Marked({ text, marks }: { text: string; marks: Mark[] }) {
  const blocks = useMemo(() => {
    const out: { kind: "h" | "li" | "p"; nodes: React.ReactNode[]; at: number }[] = [];
    let at = 0;
    const lines = text.split("\n");
    lines.forEach((line, i) => {
      const start = at; at += line.length + 1;
      if (!line.trim()) return;
      const bullet = /^[•\-–*·]\s*/.exec(line), offset = bullet ? bullet[0].length : 0, body = line.slice(offset);
      const heading = !bullet && body.length < 70 && !/[.,;!?]$/.test(body) && (body.endsWith(":") || (/^[A-Z“"'(]/.test(body) && body.split(" ").length <= 9 && Boolean(lines.slice(i + 1).find((l) => l.trim()))));
      const own = marks.filter((m) => m.start >= start + offset && m.end <= start + line.length);
      out.push({ kind: heading ? "h" : bullet ? "li" : "p", nodes: run(body, start + offset, own), at: start });
    });
    return out;
  }, [text, marks]);
  return (
    <div className="max-w-[68ch] break-words text-[15.5px] leading-[1.75] text-ink-2 [&_h3]:text-ink">
      {blocks.map((b) => b.kind === "h" ? <h3 key={b.at} className="mb-1.5 mt-6 text-[16px] font-bold first:mt-0">{b.nodes}</h3> : b.kind === "li" ? <p key={b.at} className="relative my-1 pl-5 before:absolute before:left-1 before:top-[0.72em] before:size-[5px] before:rounded-full before:bg-line-2">{b.nodes}</p> : <p key={b.at} className="my-3 first:mt-0">{b.nodes}</p>)}
    </div>
  );
}

/** Three labelled groups, so the colours never have to be decoded. The arithmetic is one click away. */
export function Fit({ job }: { job: Match }) {
  const groups: [string, string, string[], string][] = [["You have", "hl", job.have, "Nothing listed that you have"], ["Close", "hl hl-near", job.near.map((n) => n.skill), ""], ["Missing", "hl-miss", job.missing, ""]];
  return (
    <section aria-label="Why it fits">
      <p className="mb-5 text-[17px]">This job matches your resume <b className="font-bold">{job.score}% out of 100%</b>, which is {MEANING[job.verdict]}.</p>
      <dl className="grid gap-y-3.5">
        {groups.filter(([, , items, empty]) => items.length || (empty && job.need.length)).map(([label, mark, items, empty]) => (
          <div key={label} className="grid grid-cols-[6.2rem_1fr] items-baseline gap-x-3 sm:grid-cols-[7rem_1fr]">
            <dt className="font-semibold">{label}{items.length > 0 && <span className="ml-1.5 font-normal tabular-nums text-ink-3">{items.length}</span>}</dt>
            <dd className="leading-[1.95]">{items.length ? items.map((s, i) => <span key={s}>{i > 0 && ", "}<span className={mark}>{s}</span></span>) : <span className="text-ink-3">{empty}</span>}
              {label === "Close" && <span className="block text-[14px] leading-normal text-ink-3">You know {[...new Set(job.near.map((n) => n.via))].slice(0, 3).join(", ")}, which is related.</span>}</dd>
          </div>
        ))}
        {job.proof && <div className="grid grid-cols-[6.2rem_1fr] items-baseline gap-x-3 sm:grid-cols-[7rem_1fr]"><dt className="font-semibold">Lead with</dt><dd>{job.proof.label}</dd></div>}
      </dl>
      {job.cautions.length > 0 && <ul className="mt-4 grid gap-1 text-miss">{job.cautions.map((c) => <li key={c}>{c}.</li>)}</ul>}
      <details className="more mt-4"><summary>How we got {job.score}%</summary>
        <div className="mt-4 grid max-w-md gap-3.5">{PARTS.map(([key, label, weight]) => <Meter key={key} label={label} value={job.parts[key]} note={`${Math.round((job.parts[key] * weight) / 100)} of ${weight}`} />)}</div>
      </details>
    </section>
  );
}

export function StagePicker({ job }: { job: Job & { score?: number } }) {
  const { tracked, track, untrack } = useSaved(), stage = tracked[job.id]?.stage;
  if (!stage) return <button className="btn btn-line" onClick={() => track(job)}>Save</button>;
  return (
    <label className="btn btn-line !pr-2.5"><span className="sr-only">Application stage</span>
      <select className="cursor-pointer bg-transparent pr-1 font-semibold outline-none [field-sizing:content]" value={stage} onChange={(e) => (e.target.value === "remove" ? untrack(job.id) : track(job, e.target.value as Stage))}>
        {Object.entries(STAGES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}<option value="remove">Remove from tracker</option>
      </select>
    </label>
  );
}

export function JobDetail({ job, onBack, onHide, onOpenSimilar }: { job: Match; onBack?: () => void; onHide?: () => void; onOpenSimilar?: (j: Job) => void }) {
  const { profile, prefs } = useSaved();
  const [tab, setTab] = useState<"posting" | "kit">("posting"), [detail, setDetail] = useState<Detail | null>(null), [error, setError] = useState(""), [retry, setRetry] = useState(0);
  const skills = useMemo(() => (profile ? mySkills(profile, prefs) : []), [profile, prefs]);
  useEffect(() => { setTab("posting"); }, [job.id]);
  useEffect(() => {
    const c = new AbortController();
    setDetail(null); setError("");
    post<Detail>(`jobs/${job.id}`, { skills, text: job.live ? job.text || "" : "" }, c.signal).then(setDetail, (e) => { if (!c.signal.aborted) setError(e instanceof ApiError ? e.message : "The description didn't load."); });
    return () => c.abort();
  }, [job.id, job.live, job.text, skills, retry]);
  const facts = [TYPES[job.type], job.type !== "internship" && LEVELS[job.level], job.mode !== "unknown" && MODES[job.mode], job.pay_label, job.years ? `${job.years}+ years` : null, job.season, job.visa === "yes" && "Visa sponsorship", job.deadline && job.deadline * 1000 > Date.now() ? `Apply by ${day(job.deadline)}` : null].filter(Boolean);
  return (
    <article className="rise" key={job.id}>
      {onBack && <button className="btn btn-quiet btn-sm mb-5 !pl-2.5 lg:hidden" onClick={onBack}><ChevronLeft size={18} />Matches</button>}
      <div className="flex items-start justify-between gap-6">
        <div className="min-w-0"><h2 className="text-[28px] font-bold leading-[1.15] tracking-[-0.025em] sm:text-[34px]">{job.title}</h2><p className="mt-2 text-[17px] text-ink-2">{job.company}, {place(job)}</p></div>
        <div className="shrink-0 pt-1 text-right"><Score value={job.score} verdict={job.verdict} size="lg" /></div>
      </div>
      <p className="mt-2 text-ink-3">{[...facts, job.posted ? `Posted ${ago(job.posted)}` : null].filter(Boolean).join(" · ")}</p>
      <div className="mt-6 flex flex-wrap items-center gap-2">
        {job.url && <a className="btn btn-ink" href={job.url} target="_blank" rel="noopener">Apply<ArrowUpRight size={16} /></a>}
        <Link className="btn btn-line" href={`/tailor?job=${job.id}`} onClick={() => { if (job.live && job.text) sessionStorage.setItem(`job:${job.id}`, JSON.stringify({ title: job.title, company: job.company, text: job.text })); }}>Tailor my resume</Link>
        <StagePicker job={job} />
        {onHide && <button className="btn btn-quiet" onClick={onHide}>Not for me</button>}
      </div>
      <div className="mt-8"><Fit job={job} /></div>
      <div role="tablist" aria-label="Job sections" className="mt-10 flex gap-6 border-b border-line">
        {([["posting", "Posting"], ["kit", "Application kit"]] as const).map(([id, label]) => <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className="word -mb-px pb-2.5 !text-[15px]">{label}</button>)}
      </div>
      <div className="pt-6" role="tabpanel">
        {tab === "kit" ? <KitPanel key={job.id} job={job} text={detail?.text || job.text || ""} /> : error ? <Notice tone="bad" action={<button className="btn btn-line" onClick={() => setRetry((n) => n + 1)}>Try again</button>}>{error}</Notice> : !detail ? (
          <div className="grid gap-3" aria-label="Loading the description">{[92, 78, 85, 60].map((w) => <div key={w} className="skeleton h-4" style={{ width: `${w}%` }} />)}</div>
        ) : detail.text.trim() ? <Marked text={detail.text} marks={detail.marks} /> : <p className="text-ink-2">This listing links straight to the employer, so there&rsquo;s no description to mark up here.</p>}
        {tab === "posting" && detail && detail.similar.length > 0 && onOpenSimilar && (
          <details className="more mt-10"><summary>Similar roles</summary><ul className="mt-2">{detail.similar.slice(0, 5).map((s) => <li key={s.id}><button className="-mx-3 w-[calc(100%+1.5rem)] rounded-lg px-3 py-2 text-left hover:bg-sunk" onClick={() => onOpenSimilar(s)}><span className="font-medium">{s.title}</span> <span className="text-ink-2">{s.company}</span></button></li>)}</ul></details>
        )}
        <p className="mt-8 text-[13.5px] text-ink-3">From {[job.source, ...job.also].map((s) => SOURCES[s] || s).join(", ")}</p>
      </div>
    </article>
  );
}
